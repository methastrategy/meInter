use std::collections::{BTreeMap, BTreeSet};
use std::fmt;

use serde::de::{self, MapAccess, Visitor};
use serde::Deserializer;

use crate::{
    Document, Error, LayoutMode, Node, NodeId, NodeKind, Page, Stroke, LEGACY_SCHEMA_VERSION,
    SCHEMA_VERSION,
};

pub fn to_json(document: &Document) -> Result<String, Error> {
    validate(document)?;
    Ok(serde_json::to_string_pretty(document)?)
}

pub fn from_json(json: &str) -> Result<Document, Error> {
    let mut document: Document = serde_json::from_str(json)?;
    upgrade_if_legacy(&mut document)?;
    validate(&document)?;
    Ok(document)
}

pub(crate) fn upgrade_if_legacy(document: &mut Document) -> Result<(), Error> {
    if document.schema_version != SCHEMA_VERSION && document.schema_version != LEGACY_SCHEMA_VERSION
    {
        return Err(Error::SchemaVersion(document.schema_version.clone()));
    }
    if document.schema_version == LEGACY_SCHEMA_VERSION || document.pages.is_empty() {
        document.schema_version = SCHEMA_VERSION.to_owned();
        if document.pages.is_empty() {
            let page_id = "page-1".to_owned();
            document.pages.push(Page {
                id: page_id.clone(),
                name: "Page 1".to_owned(),
                root_id: document.root_id.clone(),
            });
            document.active_page_id = page_id;
        }
    }
    if document.active_page_id.is_empty() {
        document.active_page_id = document.pages[0].id.clone();
    }
    Ok(())
}

pub(crate) fn is_safe_asset_url(url: &str) -> bool {
    let trimmed = url.trim();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_control()) {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    lower.starts_with("data:image/")
        || lower.starts_with("blob:")
        || lower.starts_with("https://")
        || lower.starts_with("http://")
}

pub(crate) fn validate(document: &Document) -> Result<(), Error> {
    if document.schema_version != SCHEMA_VERSION {
        return Err(Error::SchemaVersion(document.schema_version.clone()));
    }
    if document.pages.is_empty() {
        return Err(Error::Invalid("document must have at least one page".into()));
    }

    let mut page_ids = BTreeSet::new();
    let mut page_roots = Vec::with_capacity(document.pages.len());
    for page in &document.pages {
        if page.id.trim().is_empty() || !page_ids.insert(&page.id) {
            return Err(Error::Invalid(format!(
                "invalid or duplicate page ID: {}",
                page.id
            )));
        }
        if page.name.trim().is_empty() {
            return Err(Error::Invalid(format!(
                "page name must be nonempty: {}",
                page.id
            )));
        }
        if document.nodes.get(&page.root_id).map(|n| n.kind) != Some(NodeKind::Frame) {
            return Err(Error::Invalid(format!(
                "page root must be an existing frame: {}",
                page.root_id
            )));
        }
        page_roots.push(&page.root_id);
    }

    let active_page = document
        .pages
        .iter()
        .find(|p| p.id == document.active_page_id)
        .ok_or_else(|| {
            Error::Invalid(format!(
                "active page does not exist: {}",
                document.active_page_id
            ))
        })?;
    if document.root_id != active_page.root_id {
        return Err(Error::Invalid(
            "rootId must match the active page rootId".into(),
        ));
    }

    for (asset_id, url) in &document.assets {
        if asset_id.trim().is_empty() {
            return Err(Error::Invalid("empty asset ID".into()));
        }
        if !is_safe_asset_url(url) {
            return Err(Error::Invalid(format!(
                "unsupported or unsafe asset URL for {asset_id}"
            )));
        }
    }

    let tokens = &document.tokens;
    for (group, values) in [
        ("spacing", &tokens.spacing),
        ("radius", &tokens.radius),
        ("fontSize", &tokens.font_size),
    ] {
        for (name, &value) in values {
            if name.trim().is_empty() {
                return Err(Error::Invalid(format!("empty {group} token name")));
            }
            nonnegative(value, group)?;
        }
    }
    if tokens
        .color
        .iter()
        .any(|(name, value)| name.trim().is_empty() || value.trim().is_empty())
    {
        return Err(Error::Invalid(
            "color token names and values must be nonempty".into(),
        ));
    }

    let mut visited = BTreeSet::new();
    let mut pending: Vec<(&NodeId, usize)> = page_roots.into_iter().rev().map(|id| (id, 0)).collect();
    while let Some((id, depth)) = pending.pop() {
        // Layout descends the scene recursively, including on wasm32.
        if depth > 128 {
            return Err(Error::Invalid(
                "scene tree exceeds 128 levels below the root".into(),
            ));
        }
        if !visited.insert(id) {
            return Err(Error::Invalid(format!("cycle or repeated child: {id}")));
        }
        let node = document
            .nodes
            .get(id)
            .ok_or_else(|| Error::Invalid(format!("missing node: {id}")))?;
        if id.trim().is_empty() || &node.id != id {
            return Err(Error::Invalid(format!(
                "node ID does not match its key: {id}"
            )));
        }
        let props = &node.props;
        if node.kind != NodeKind::Frame
            && (!node.children.is_empty() || props.layout_mode != LayoutMode::Free)
        {
            return Err(Error::Invalid(format!(
                "only frames can have children or flex layout: {id}"
            )));
        }
        if !props.x.is_finite() || !props.y.is_finite() {
            return Err(Error::Invalid(format!(
                "node position must be finite: {id}"
            )));
        }
        nonnegative(props.width, "width")?;
        nonnegative(props.height, "height")?;

        let padding = &props.padding;
        for value in [
            &props.gap,
            &padding.top,
            &padding.right,
            &padding.bottom,
            &padding.left,
        ] {
            nonnegative(tokens.resolve_spacing(value)?, "gap or padding")?;
        }
        if let Some(fill) = &props.fill {
            validate_color(tokens.resolve_color(fill)?)?;
        }
        match &props.stroke {
            Some(Stroke::Color(color)) => validate_color(tokens.resolve_color(color)?)?,
            Some(Stroke::Styled(stroke)) => {
                validate_color(tokens.resolve_color(&stroke.color)?)?;
                nonnegative(tokens.resolve_spacing(&stroke.width)?, "stroke width")?;
            }
            None => {}
        }
        if let Some(radius) = &props.radius {
            nonnegative(tokens.resolve_radius(radius)?, "radius")?;
        }
        if let Some(text) = &props.text {
            if node.kind != NodeKind::Text || !(1..=1000).contains(&text.font_weight) {
                return Err(Error::Invalid(format!("invalid text properties: {id}")));
            }
            nonnegative(tokens.resolve_font_size(&text.font_size)?, "font size")?;
            nonnegative(text.line_height, "line height")?;
        }
        if let Some(image) = &props.image {
            if node.kind != NodeKind::Image || image.asset_id.trim().is_empty() {
                return Err(Error::Invalid(format!("invalid image properties: {id}")));
            }
        }
        pending.extend(node.children.iter().rev().map(|child| (child, depth + 1)));
    }
    if visited.len() != document.nodes.len() {
        return Err(Error::Invalid(
            "document has nodes unreachable from its page roots".into(),
        ));
    }
    Ok(())
}

fn nonnegative(value: f32, field: &str) -> Result<(), Error> {
    if !value.is_finite() || value < 0.0 {
        return Err(Error::Invalid(format!(
            "{field} must be finite and nonnegative"
        )));
    }
    Ok(())
}

fn validate_color(value: &str) -> Result<(), Error> {
    if value.trim().is_empty() {
        return Err(Error::Invalid("color must be nonempty".into()));
    }
    Ok(())
}

pub(crate) fn unique_nodes<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<BTreeMap<NodeId, Node>, D::Error> {
    struct Nodes;

    impl<'de> Visitor<'de> for Nodes {
        type Value = BTreeMap<NodeId, Node>;

        fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
            formatter.write_str("an object with unique node IDs")
        }

        fn visit_map<M: MapAccess<'de>>(self, mut map: M) -> Result<Self::Value, M::Error> {
            let mut nodes = BTreeMap::new();
            while let Some((id, node)) = map.next_entry::<NodeId, Node>()? {
                match nodes.entry(id) {
                    std::collections::btree_map::Entry::Vacant(entry) => {
                        entry.insert(node);
                    }
                    std::collections::btree_map::Entry::Occupied(entry) => {
                        return Err(de::Error::custom(format!(
                            "duplicate node ID: {}",
                            entry.key()
                        )));
                    }
                }
            }
            Ok(nodes)
        }
    }
    deserializer.deserialize_map(Nodes)
}
