use serde::Serialize;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{mpsc, Mutex};
use std::time::Duration;
use tauri::{Manager, WindowEvent};

struct EmbeddedDaemonState {
  child: Mutex<Option<Child>>,
  port: Mutex<Option<u16>>,
}

impl Default for EmbeddedDaemonState {
  fn default() -> Self {
    Self {
      child: Mutex::new(None),
      port: Mutex::new(None),
    }
  }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EmbeddedDaemonInfo {
  base_url: String,
  port: u16,
  token: String,
}

fn hex_encode(bytes: &[u8]) -> String {
  const HEX: &[u8; 16] = b"0123456789abcdef";
  let mut out = String::with_capacity(bytes.len() * 2);
  for &b in bytes {
    out.push(HEX[(b >> 4) as usize] as char);
    out.push(HEX[(b & 0x0f) as usize] as char);
  }
  out
}

#[cfg(windows)]
fn fill_csprng(buf: &mut [u8]) -> Result<(), String> {
  #[link(name = "bcrypt")]
  unsafe extern "system" {
    fn BCryptGenRandom(
      h_algorithm: *mut core::ffi::c_void,
      pb_buffer: *mut u8,
      cb_buffer: u32,
      dw_flags: u32,
    ) -> i32;
  }
  const BCRYPT_USE_SYSTEM_PREFERRED_RNG: u32 = 0x0000_0002;
  let status = unsafe {
    BCryptGenRandom(
      std::ptr::null_mut(),
      buf.as_mut_ptr(),
      buf.len() as u32,
      BCRYPT_USE_SYSTEM_PREFERRED_RNG,
    )
  };
  if status == 0 {
    Ok(())
  } else {
    Err(format!("csprng-failed: BCryptGenRandom returned status {status}"))
  }
}

#[cfg(unix)]
fn fill_csprng(buf: &mut [u8]) -> Result<(), String> {
  use std::io::Read;
  let mut file = std::fs::File::open("/dev/urandom")
    .map_err(|e| format!("csprng-failed: unable to open /dev/urandom: {e}"))?;
  file
    .read_exact(buf)
    .map_err(|e| format!("csprng-failed: unable to read /dev/urandom: {e}"))
}

#[cfg(not(any(windows, unix)))]
fn fill_csprng(_buf: &mut [u8]) -> Result<(), String> {
  Err("csprng-failed: unsupported platform".to_string())
}

fn generate_bearer_token() -> Result<String, String> {
  let mut bytes = [0u8; 24];
  fill_csprng(&mut bytes)?;
  Ok(hex_encode(&bytes))
}

fn validate_root_dir(root_dir: &str) -> Result<PathBuf, String> {
  let trimmed = root_dir.trim();
  if trimmed.is_empty() || trimmed.contains('\0') {
    return Err("invalid-root-dir: Directory path is empty or invalid.".to_string());
  }
  let canonical = std::fs::canonicalize(trimmed)
    .map_err(|e| format!("invalid-root-dir: Directory does not exist or cannot be resolved: {e}"))?;
  if !canonical.is_dir() {
    return Err("invalid-root-dir: Path is not a directory.".to_string());
  }
  Ok(canonical)
}

fn validate_loopback_url(raw: &str) -> Result<String, String> {
  let trimmed = raw.trim();
  if trimmed.is_empty() {
    return Err("invalid-target-url: Target URL is empty.".to_string());
  }
  if trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
    return Err("invalid-target-url: Target URL contains whitespace or control characters.".to_string());
  }
  let after_scheme = trimmed
    .strip_prefix("http://")
    .or_else(|| trimmed.strip_prefix("https://"))
    .ok_or_else(|| "invalid-target-url: Target URL must use http:// or https://.".to_string())?;

  let authority = after_scheme.split('/').next().unwrap_or("");
  if authority.is_empty() || authority.contains('@') {
    return Err("invalid-target-url: Target URL authority is invalid or embeds credentials.".to_string());
  }

  let (host, port_part) = if let Some(rest) = authority.strip_prefix('[') {
    let end = rest
      .find(']')
      .ok_or_else(|| "invalid-target-url: Unterminated IPv6 host.".to_string())?;
    let ipv6 = &rest[..end];
    let trailing = &rest[end + 1..];
    let port_opt = if trailing.is_empty() {
      None
    } else if let Some(p) = trailing.strip_prefix(':') {
      Some(p)
    } else {
      return Err("invalid-target-url: Invalid IPv6 authority.".to_string());
    };
    (ipv6, port_opt)
  } else if let Some((h, p)) = authority.split_once(':') {
    (h, Some(p))
  } else {
    (authority, None)
  };

  let host_lower = host.to_ascii_lowercase();
  if host_lower != "127.0.0.1" && host_lower != "localhost" && host_lower != "::1" {
    return Err("invalid-target-url: Target URL must be strictly loopback (127.0.0.1, localhost, or [::1]).".to_string());
  }

  if let Some(port_str) = port_part {
    let parsed: u16 = port_str
      .parse()
      .map_err(|_| "invalid-target-url: Invalid port number.".to_string())?;
    if parsed == 0 {
      return Err("invalid-target-url: Port must be between 1 and 65535.".to_string());
    }
  }

  Ok(trimmed.to_string())
}

fn resolve_daemon_script(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let mut candidates: Vec<PathBuf> = Vec::new();
  if let Ok(res_dir) = app.path().resource_dir() {
    candidates.push(res_dir.join("daemon-server.mjs"));
    candidates.push(res_dir.join("dist").join("daemon-server.mjs"));
  }
  if let Ok(cwd) = std::env::current_dir() {
    candidates.push(cwd.join("dist").join("daemon-server.mjs"));
    candidates.push(cwd.join("..").join("dist").join("daemon-server.mjs"));
  }
  if let Ok(exe) = std::env::current_exe() {
    if let Some(parent) = exe.parent() {
      candidates.push(parent.join("daemon-server.mjs"));
      candidates.push(parent.join("resources").join("daemon-server.mjs"));
    }
  }

  for path in &candidates {
    if path.is_file() {
      return Ok(path.clone());
    }
  }

  Err("daemon-script-not-found: dist/daemon-server.mjs is missing. Run npm run daemon:build first.".to_string())
}

fn parse_listening_port(line: &str) -> Option<u16> {
  let marker = "http://";
  let idx = line.find(marker)?;
  let rest = &line[idx + marker.len()..];
  let authority = rest.split(|c: char| c == '/' || c.is_whitespace()).next()?;
  let port_str = authority.rsplit_once(':')?.1;
  let port: u16 = port_str.parse().ok()?;
  if port == 0 {
    return None;
  }
  Some(port)
}

fn kill_child_in_state(state: &EmbeddedDaemonState) {
  if let Ok(mut guard) = state.child.lock() {
    if let Some(mut child) = guard.take() {
      let _ = child.kill();
      let _ = child.wait();
    }
  }
  if let Ok(mut port_guard) = state.port.lock() {
    *port_guard = None;
  }
}

fn spawn_daemon_command(script_path: &Path, root_dir: &Path, token: &str) -> Command {
  let mut cmd = Command::new("node");
  cmd
    .arg(script_path)
    .current_dir(root_dir)
    .env("MEINTER_DAEMON_PORT", "0")
    .env("MEINTER_DAEMON_TOKEN", token)
    .stdin(Stdio::null())
    .stdout(Stdio::piped())
    .stderr(Stdio::null());

  #[cfg(windows)]
  {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
  }

  cmd
}

#[tauri::command]
fn start_embedded_daemon(
  app: tauri::AppHandle,
  state: tauri::State<'_, EmbeddedDaemonState>,
  root_dir: String,
  target_url: Option<String>,
) -> Result<EmbeddedDaemonInfo, String> {
  let canonical_root = validate_root_dir(&root_dir)?;
  // Validated here upfront; the frontend forwards `targetUrl` to POST /api/workspace/open.
  if let Some(url) = target_url.as_deref() {
    let _ = validate_loopback_url(url)?;
  }
  let script_path = resolve_daemon_script(&app)?;
  let token = generate_bearer_token()?;

  // Terminate any prior embedded daemon instance cleanly before spawning a new one.
  kill_child_in_state(&state);

  let mut cmd = spawn_daemon_command(&script_path, &canonical_root, &token);
  let mut child = cmd.spawn().map_err(|err| {
    if err.kind() == std::io::ErrorKind::NotFound {
      "node-not-found: Node.js was not found on PATH. Install Node.js or use Static Inliner preview.".to_string()
    } else {
      format!("daemon-spawn-failed: {err}")
    }
  })?;

  let stdout = child
    .stdout
    .take()
    .ok_or_else(|| {
      let _ = child.kill();
      let _ = child.wait();
      "daemon-stdout-unavailable: Failed to capture daemon stdout.".to_string()
    })?;

  let (tx, rx) = mpsc::channel::<Result<u16, String>>();
  std::thread::spawn(move || {
    let reader = BufReader::new(stdout);
    let mut sent = false;
    for line_res in reader.lines() {
      let Ok(line) = line_res else {
        break;
      };
      if !sent {
        if let Some(port) = parse_listening_port(&line) {
          let _ = tx.send(Ok(port));
          sent = true;
        }
      }
      // Intentionally do not log stdout lines (daemon may print its bearer token).
    }
    if !sent {
      let _ = tx.send(Err(
        "daemon-port-missing: Embedded daemon exited or did not report a non-zero listening port.".to_string(),
      ));
    }
  });

  let port = match rx.recv_timeout(Duration::from_secs(8)) {
    Ok(Ok(p)) => p,
    Ok(Err(msg)) => {
      let _ = child.kill();
      let _ = child.wait();
      return Err(msg);
    }
    Err(_) => {
      let _ = child.kill();
      let _ = child.wait();
      return Err("daemon-timeout: Timed out waiting for embedded daemon listening port.".to_string());
    }
  };

  if let Ok(mut guard) = state.child.lock() {
    *guard = Some(child);
  }
  if let Ok(mut port_guard) = state.port.lock() {
    *port_guard = Some(port);
  }

  Ok(EmbeddedDaemonInfo {
    base_url: format!("http://127.0.0.1:{port}"),
    port,
    token,
  })
}

#[tauri::command]
fn stop_embedded_daemon(state: tauri::State<'_, EmbeddedDaemonState>) -> Result<(), String> {
  kill_child_in_state(&state);
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(EmbeddedDaemonState::default())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .invoke_handler(tauri::generate_handler![
      start_embedded_daemon,
      stop_embedded_daemon
    ])
    .on_window_event(|window, event| {
      if matches!(event, WindowEvent::Destroyed) {
        let state = window.state::<EmbeddedDaemonState>();
        kill_child_in_state(&state);
      }
    })
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building application");
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn validates_loopback_urls_strictly() {
    assert!(validate_loopback_url("http://127.0.0.1:5173").is_ok());
    assert!(validate_loopback_url("http://localhost:3000/app").is_ok());
    assert!(validate_loopback_url("https://[::1]:8443").is_ok());

    assert!(validate_loopback_url("http://192.168.1.5:5173").is_err());
    assert!(validate_loopback_url("http://169.254.169.254/latest/meta-data").is_err());
    assert!(validate_loopback_url("http://example.com").is_err());
    assert!(validate_loopback_url("file:///etc/passwd").is_err());
    assert!(validate_loopback_url("http://user:pass@127.0.0.1:5173").is_err());
    assert!(validate_loopback_url("http://127.0.0.1:0").is_err());
  }

  #[test]
  fn parses_listening_port_and_rejects_zero() {
    assert_eq!(
      parse_listening_port("[meInter daemon] Listening on http://127.0.0.1:5185"),
      Some(5185)
    );
    assert_eq!(
      parse_listening_port("[meInter daemon] Listening on http://127.0.0.1:0"),
      None
    );
    assert_eq!(parse_listening_port("unrelated log line"), None);
  }

  #[test]
  fn generates_non_empty_hex_csprng_token() {
    let t1 = generate_bearer_token().expect("csprng token 1");
    let t2 = generate_bearer_token().expect("csprng token 2");
    assert_eq!(t1.len(), 48);
    assert_eq!(t2.len(), 48);
    assert_ne!(t1, t2);
    assert!(t1.chars().all(|c| c.is_ascii_hexdigit()));
  }
}
