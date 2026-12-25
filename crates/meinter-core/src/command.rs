use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Deserializer, Serialize};

use crate::{
    codec::{is_safe_asset_url, validate},
    AlignItems, Document, Error, Fill, ImageProps, JustifyContent, LayoutMode, Node, NodeId,
    NodeKind, NodeProps, NodeSpec, Padding, Page, PageId, Radius, Sizing, Stroke, TextProps,
    TokenOr, TokenValue,
};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", deny_unknown_fields)]
pub enum Command {
    CreateNode {
        parent_id: Option<NodeId>,
        node: NodeSpec,
        index: Option<usize>,
    },
    UpdateProps {
        node_id: NodeId,
        patch: NodePatch,
    },
    MoveNodes {
        node_ids: Vec<NodeId>,
        dx: f32,
        dy: f32,
    },
    ReparentNode {
        node_id: NodeId,
        new_parent_id: NodeId,
        index: Option<usize>,
    },
    DeleteNodes {
        node_ids: Vec<NodeId>,
    },
    SetToken {
        key: String,
        value: TokenValue,
    },
    CreatePage {
        page_id: PageId,
        name: String,
    },
    RenamePage {
        page_id: PageId,
        name: String,
    },
    DeletePage {
        page_id: PageId,
    },
    SetActivePage {
        page_id: PageId,
    },
    CreateComponent {
        node_id: NodeId,
    },
    InstantiateComponent {
        component_id: NodeId,
        parent_id: Option<NodeId>,
        instance_id: NodeId,
        x: f32,
        y: f32,
    },
    DetachInstance {
        node_id: NodeId,
    },
    SetAsset {
        asset_id: String,
        data_url: String,
    },
    RemoveAsset {
        asset_id: String,
    },
    Undo,
    Redo,
}

#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct NodePatch {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub x: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub y: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub layout_mode: Option<LayoutMode>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gap: Option<TokenOr<f32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub padding: Option<Padding>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub align_items: Option<AlignItems>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub justify_content: Option<JustifyContent>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sizing: Option<Sizing>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub fill: Option<Option<Fill>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub stroke: Option<Option<Stroke>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub radius: Option<Option<Radius>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub text: Option<Option<TextProps>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub image: Option<Option<ImageProps>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub component_id: Option<Option<NodeId>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub instance_of: Option<Option<NodeId>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub source_node_id: Option<Option<NodeId>>,
    #[serde(deserialize_with = "nullable", skip_serializing_if = "Option::is_none")]
    pub overrides: Option<Option<BTreeMap<NodeId, NodePatch>>>,
}

// An omitted property leaves the current value intact. Explicit null clears it.
fn nullable<'de, D: Deserializer<'de>, T: Deserialize<'de>>(
    deserializer: D,
) -> Result<Option<Option<T>>, D::Error> {
    Option::deserialize(deserializer).map(Some)
}

impl NodePatch {
    fn apply(self, props: &mut NodeProps) {
        *props = NodeProps {
            name: self.name.unwrap_or_else(|| std::mem::take(&mut props.name)),
            x: self.x.unwrap_or(props.x),
            y: self.y.unwrap_or(props.y),
            width: self.width.unwrap_or(props.width),
            height: self.height.unwrap_or(props.height),
            layout_mode: self.layout_mode.unwrap_or(props.layout_mode),
            gap: self.gap.unwrap_or_else(|| std::mem::take(&mut props.gap)),
            padding: self
                .padding
                .unwrap_or_else(|| std::mem::take(&mut props.padding)),
            align_items: self.align_items.unwrap_or(props.align_items),
            justify_content: self.justify_content.unwrap_or(props.justify_content),
            sizing: self.sizing.unwrap_or(props.sizing),
            fill: self.fill.unwrap_or_else(|| props.fill.take()),
            stroke: self.stroke.unwrap_or_else(|| props.stroke.take()),
            radius: self.radius.unwrap_or_else(|| props.radius.take()),
            text: self.text.unwrap_or_else(|| props.text.take()),
            image: self.image.unwrap_or_else(|| props.image.take()),
            component_id: self
                .component_id
                .unwrap_or_else(|| props.component_id.take()),
            instance_of: self
                .instance_of
                .unwrap_or_else(|| props.instance_of.take()),
            source_node_id: self
                .source_node_id
                .unwrap_or_else(|| props.source_node_id.take()),
            overrides: self.overrides.unwrap_or_else(|| props.overrides.take()),
        };
    }

    fn merge_into(&mut self, incoming: &NodePatch) {
        if incoming.name.is_some() { self.name.clone_from(&incoming.name); }
        if incoming.x.is_some() { self.x = incoming.x; }
        if incoming.y.is_some() { self.y = incoming.y; }
        if incoming.width.is_some() { self.width = incoming.width; }
        if incoming.height.is_some() { self.height = incoming.height; }
        if incoming.layout_mode.is_some() { self.layout_mode = incoming.layout_mode; }
        if incoming.gap.is_some() { self.gap.clone_from(&incoming.gap); }
        if incoming.padding.is_some() { self.padding.clone_from(&incoming.padding); }
        if incoming.align_items.is_some() { self.align_items = incoming.align_items; }
        if incoming.justify_content.is_some() { self.justify_content = incoming.justify_content; }
        if incoming.sizing.is_some() { self.sizing = incoming.sizing; }
        if incoming.fill.is_some() { self.fill.clone_from(&incoming.fill); }
        if incoming.stroke.is_some() { self.stroke.clone_from(&incoming.stroke); }
        if incoming.radius.is_some() { self.radius.clone_from(&incoming.radius); }
        if incoming.text.is_some() { self.text.clone_from(&incoming.text); }
        if incoming.image.is_some() { self.image.clone_from(&incoming.image); }
    }

    fn without_overridden(&self, existing: Option<&NodePatch>) -> NodePatch {
        let mut out = self.clone();
        if let Some(ov) = existing {
            if ov.name.is_some() { out.name = None; }
            if ov.x.is_some() { out.x = None; }
            if ov.y.is_some() { out.y = None; }
            if ov.width.is_some() { out.width = None; }
            if ov.height.is_some() { out.height = None; }
            if ov.layout_mode.is_some() { out.layout_mode = None; }
            if ov.gap.is_some() { out.gap = None; }
            if ov.padding.is_some() { out.padding = None; }
            if ov.align_items.is_some() { out.align_items = None; }
            if ov.justify_content.is_some() { out.justify_content = None; }
            if ov.sizing.is_some() { out.sizing = None; }
            if ov.fill.is_some() { out.fill = None; }
            if ov.stroke.is_some() { out.stroke = None; }
            if ov.radius.is_some() { out.radius = None; }
            if ov.text.is_some() { out.text = None; }
            if ov.image.is_some() { out.image = None; }
        }
        // Never overwrite component identity/instance tracking during sync.
        out.component_id = None;
        out.instance_of = None;
        out.source_node_id = None;
        out.overrides = None;
        out
    }

    fn is_empty_sync(&self) -> bool {
        self.name.is_none()
            && self.x.is_none()
            && self.y.is_none()
            && self.width.is_none()
            && self.height.is_none()
            && self.layout_mode.is_none()
            && self.gap.is_none()
            && self.padding.is_none()
            && self.align_items.is_none()
            && self.justify_content.is_none()
            && self.sizing.is_none()
            && self.fill.is_none()
            && self.stroke.is_none()
            && self.radius.is_none()
            && self.text.is_none()
            && self.image.is_none()
    }
}

type UndoStack = Vec<Document>;
type RedoStack = Vec<Document>;

#[derive(Debug, Default)]
pub struct Engine {
    document: Document,
    undo: UndoStack,
    redo: RedoStack,
}

impl Engine {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn document(&self) -> &Document {
        &self.document
    }

    pub fn replace_document(&mut self, document: Document) -> Result<(), Error> {
        validate(&document)?;
        self.document = document;
        self.undo.clear();
        self.redo.clear();
        Ok(())
    }

    /// Applies the same validation as dispatch without changing state or history.
    pub fn preview_edit(&self, edit: Command) -> Result<Document, Error> {
        if matches!(edit, Command::Undo | Command::Redo) {
            return Err(Error::Invalid(
                "history commands cannot be previewed".into(),
            ));
        }
        let mut next = self.document.clone();
        apply(&mut next, edit)?;
        validate(&next)?;
        Ok(next)
    }

    pub fn dispatch(&mut self, command: Command) -> Result<&Document, Error> {
        match command {
            Command::Undo => {
                if let Some(previous) = self.undo.pop() {
                    self.redo
                        .push(std::mem::replace(&mut self.document, previous));
                }
            }
            Command::Redo => {
                if let Some(next) = self.redo.pop() {
                    self.undo.push(std::mem::replace(&mut self.document, next));
                }
            }
            edit => {
                let next = self.preview_edit(edit)?;
                if next != self.document {
                    self.undo.push(std::mem::replace(&mut self.document, next));
                    self.redo.clear();
                }
            }
        }
        Ok(&self.document)
    }
}

fn apply(document: &mut Document, command: Command) -> Result<(), Error> {
    match command {
        Command::CreateNode {
            parent_id,
            node,
            index,
        } => {
            let parent = parent_id.unwrap_or_else(|| document.root_id.clone());
            if document.nodes.contains_key(&node.id) {
                return Err(Error::Invalid(format!("node already exists: {}", node.id)));
            }
            insert_child(document, &parent, node.id.clone(), index)?;
            document.nodes.insert(node.id.clone(), node.into());
        }
        Command::UpdateProps { node_id, patch } => {
            let instance_owner = find_instance_ancestor(document, &node_id);
            let master_owner = if instance_owner.is_none() {
                find_master_ancestor(document, &node_id)
            } else {
                None
            };

            let patch_copy = patch.clone();
            patch.apply(&mut node_mut(document, &node_id)?.props);

            if let Some((inst_root_id, src_id, is_inst_root)) = instance_owner {
                // Record local override (ignore root x/y moves on the instance itself).
                let mut recorded = patch_copy.clone();
                if is_inst_root {
                    recorded.x = None;
                    recorded.y = None;
                }
                if !recorded.is_empty_sync() {
                    if let Some(inst_root) = document.nodes.get_mut(&inst_root_id) {
                        let map = inst_root.props.overrides.get_or_insert_with(BTreeMap::new);
                        map.entry(src_id)
                            .and_modify(|existing| existing.merge_into(&recorded))
                            .or_insert(recorded);
                    }
                }
            } else if let Some(component_id) = master_owner {
                propagate_master_patch(document, &component_id, &node_id, &patch_copy);
            }
        }
        Command::MoveNodes { node_ids, dx, dy } => {
            if !dx.is_finite() || !dy.is_finite() {
                return Err(Error::Invalid("move delta must be finite".into()));
            }
            // Move each explicitly named node once in its local coordinate space.
            for id in node_ids.into_iter().collect::<BTreeSet<_>>() {
                let props = &mut node_mut(document, &id)?.props;
                props.x += dx;
                props.y += dy;
            }
        }
        Command::ReparentNode {
            node_id,
            new_parent_id,
            index,
        } => {
            if is_any_page_root(document, &node_id) {
                return Err(Error::Invalid("cannot reparent a page root".into()));
            }
            let parent = document
                .nodes
                .values_mut()
                .find(|node| node.children.contains(&node_id))
                .ok_or_else(|| missing_node(&node_id))?;
            parent.children.retain(|child| child != &node_id);
            insert_child(document, &new_parent_id, node_id, index)?;
        }
        Command::DeleteNodes { node_ids } => {
            let mut pending = node_ids;
            for id in &pending {
                if is_any_page_root(document, id) {
                    return Err(Error::Invalid("cannot delete a page root".into()));
                }
                if !document.nodes.contains_key(id) {
                    return Err(missing_node(id));
                }
            }
            let mut removed = BTreeSet::new();
            while let Some(id) = pending.pop() {
                if let Some(node) = document.nodes.remove(&id) {
                    pending.extend(node.children);
                    removed.insert(id);
                }
            }
            for node in document.nodes.values_mut() {
                node.children.retain(|child| !removed.contains(child));
            }
        }
        Command::SetToken { key, value } => document.tokens.set(&key, value)?,
        Command::CreatePage { page_id, name } => {
            if page_id.trim().is_empty() || name.trim().is_empty() {
                return Err(Error::Invalid("page ID and name must be nonempty".into()));
            }
            if document.pages.iter().any(|p| p.id == page_id) {
                return Err(Error::Invalid(format!("page already exists: {page_id}")));
            }
            let root_id = format!("root-{page_id}");
            if document.nodes.contains_key(&root_id) {
                return Err(Error::Invalid(format!("node already exists: {root_id}")));
            }
            let mut root = NodeSpec::new(&root_id, NodeKind::Frame);
            root.props.name = name.trim().to_owned();
            root.props.width = 1440.0;
            root.props.height = 900.0;
            document.nodes.insert(root_id.clone(), root.into());
            document.pages.push(Page {
                id: page_id.clone(),
                name: name.trim().to_owned(),
                root_id: root_id.clone(),
            });
            document.active_page_id = page_id;
            document.root_id = root_id;
        }
        Command::RenamePage { page_id, name } => {
            let trimmed = name.trim();
            if trimmed.is_empty() {
                return Err(Error::Invalid("page name must be nonempty".into()));
            }
            let page = document
                .pages
                .iter_mut()
                .find(|p| p.id == page_id)
                .ok_or_else(|| Error::Invalid(format!("missing page: {page_id}")))?;
            page.name = trimmed.to_owned();
            let root_id = page.root_id.clone();
            if let Some(root) = document.nodes.get_mut(&root_id) {
                root.props.name = trimmed.to_owned();
            }
        }
        Command::DeletePage { page_id } => {
            if document.pages.len() <= 1 {
                return Err(Error::Invalid("cannot delete the last page".into()));
            }
            let idx = document
                .pages
                .iter()
                .position(|p| p.id == page_id)
                .ok_or_else(|| Error::Invalid(format!("missing page: {page_id}")))?;
            let removed_page = document.pages.remove(idx);
            let mut pending = vec![removed_page.root_id];
            while let Some(id) = pending.pop() {
                if let Some(node) = document.nodes.remove(&id) {
                    pending.extend(node.children);
                }
            }
            if document.active_page_id == page_id {
                let next_page = &document.pages[0];
                document.active_page_id = next_page.id.clone();
                document.root_id = next_page.root_id.clone();
            }
        }
        Command::SetActivePage { page_id } => {
            let page = document
                .pages
                .iter()
                .find(|p| p.id == page_id)
                .ok_or_else(|| Error::Invalid(format!("missing page: {page_id}")))?;
            document.active_page_id = page.id.clone();
            document.root_id = page.root_id.clone();
        }
        Command::CreateComponent { node_id } => {
            if is_any_page_root(document, &node_id) {
                return Err(Error::Invalid(
                    "cannot turn a page root into a component".into(),
                ));
            }
            let node = node_mut(document, &node_id)?;
            if node.kind != NodeKind::Frame {
                return Err(Error::Invalid(
                    "only frames can become component masters".into(),
                ));
            }
            if node.props.instance_of.is_some() {
                return Err(Error::Invalid(
                    "detach instance before converting to a component".into(),
                ));
            }
            node.props.component_id = Some(node_id);
        }
        Command::InstantiateComponent {
            component_id,
            parent_id,
            instance_id,
            x,
            y,
        } => {
            if !x.is_finite() || !y.is_finite() {
                return Err(Error::Invalid("instance position must be finite".into()));
            }
            if document.nodes.contains_key(&instance_id) {
                return Err(Error::Invalid(format!(
                    "node already exists: {instance_id}"
                )));
            }
            let master_id = document
                .nodes
                .values()
                .find(|n| n.props.component_id.as_deref() == Some(&component_id))
                .map(|n| n.id.clone())
                .ok_or_else(|| Error::Invalid(format!("missing component: {component_id}")))?;
            let parent = parent_id.unwrap_or_else(|| document.root_id.clone());
            clone_subtree_as_instance(
                document,
                &master_id,
                &instance_id,
                &component_id,
                &parent,
                x,
                y,
            )?;
        }
        Command::DetachInstance { node_id } => {
            if document
                .nodes
                .get(&node_id)
                .is_none_or(|n| n.props.instance_of.is_none())
            {
                return Err(Error::Invalid(format!(
                    "node is not a component instance: {node_id}"
                )));
            }
            let mut pending = vec![node_id.clone()];
            while let Some(id) = pending.pop() {
                if let Some(node) = document.nodes.get_mut(&id) {
                    node.props.instance_of = None;
                    node.props.source_node_id = None;
                    node.props.overrides = None;
                    pending.extend(node.children.clone());
                }
            }
        }
        Command::SetAsset { asset_id, data_url } => {
            if asset_id.trim().is_empty() {
                return Err(Error::Invalid("asset ID must be nonempty".into()));
            }
            if !is_safe_asset_url(&data_url) {
                return Err(Error::Invalid("unsupported or unsafe asset URL".into()));
            }
            document.assets.insert(asset_id, data_url);
        }
        Command::RemoveAsset { asset_id } => {
            document.assets.remove(&asset_id);
        }
        Command::Undo | Command::Redo => unreachable!("history commands are handled by Engine"),
    }
    Ok(())
}

fn is_any_page_root(document: &Document, node_id: &str) -> bool {
    document.root_id == node_id || document.pages.iter().any(|p| p.root_id == node_id)
}

fn find_parent(document: &Document, node_id: &str) -> Option<NodeId> {
    document
        .nodes
        .values()
        .find(|n| n.children.iter().any(|c| c == node_id))
        .map(|n| n.id.clone())
}

/// Returns `(instance_root_id, source_node_id, is_instance_root)` if `node_id` is an instance or inside one.
fn find_instance_ancestor(document: &Document, node_id: &str) -> Option<(NodeId, NodeId, bool)> {
    let mut cur = node_id.to_owned();
    let mut depth = 0;
    loop {
        let node = document.nodes.get(&cur)?;
        if node.props.instance_of.is_some() {
            let src = document
                .nodes
                .get(node_id)?
                .props
                .source_node_id
                .clone()
                .unwrap_or_else(|| node_id.to_owned());
            return Some((cur, src, depth == 0));
        }
        cur = find_parent(document, &cur)?;
        depth += 1;
        if depth > 128 {
            return None;
        }
    }
}

/// Returns `component_id` if `node_id` is a component master or inside one.
fn find_master_ancestor(document: &Document, node_id: &str) -> Option<NodeId> {
    let mut cur = node_id.to_owned();
    let mut depth = 0;
    loop {
        let node = document.nodes.get(&cur)?;
        if let Some(cid) = &node.props.component_id {
            if node.props.instance_of.is_none() {
                return Some(cid.clone());
            }
        }
        cur = find_parent(document, &cur)?;
        depth += 1;
        if depth > 128 {
            return None;
        }
    }
}

fn propagate_master_patch(
    document: &mut Document,
    component_id: &str,
    master_node_id: &str,
    patch: &NodePatch,
) {
    let instance_roots: Vec<NodeId> = document
        .nodes
        .values()
        .filter(|n| n.props.instance_of.as_deref() == Some(component_id))
        .map(|n| n.id.clone())
        .collect();

    for inst_root_id in instance_roots {
        let overrides_for_node = document
            .nodes
            .get(&inst_root_id)
            .and_then(|n| n.props.overrides.as_ref())
            .and_then(|map| map.get(master_node_id))
            .cloned();

        let mut filtered = patch.without_overridden(overrides_for_node.as_ref());
        // Keep each instance positioned independently in its parent container.
        if document
            .nodes
            .get(master_node_id)
            .is_some_and(|n| n.props.component_id.as_deref() == Some(component_id))
        {
            filtered.x = None;
            filtered.y = None;
        }
        if filtered.is_empty_sync() {
            continue;
        }

        let mut target_id = None;
        let mut pending = vec![inst_root_id.clone()];
        while let Some(cur) = pending.pop() {
            if let Some(node) = document.nodes.get(&cur) {
                if node.props.source_node_id.as_deref() == Some(master_node_id) {
                    target_id = Some(cur);
                    break;
                }
                pending.extend(node.children.clone());
            }
        }

        if let Some(tid) = target_id {
            if let Some(target) = document.nodes.get_mut(&tid) {
                filtered.apply(&mut target.props);
            }
        }
    }
}

fn clone_subtree_as_instance(
    document: &mut Document,
    master_id: &str,
    instance_root_id: &str,
    component_id: &str,
    parent_id: &str,
    x: f32,
    y: f32,
) -> Result<(), Error> {
    let mut created_nodes: Vec<(NodeId, Node)> = Vec::new();
    let mut stack = vec![(master_id.to_owned(), true)];
    while let Some((src_id, is_root)) = stack.pop() {
        let src = document
            .nodes
            .get(&src_id)
            .ok_or_else(|| missing_node(&src_id))?
            .clone();
        let new_id = if is_root {
            instance_root_id.to_owned()
        } else {
            format!("{instance_root_id}__{src_id}")
        };
        if document.nodes.contains_key(&new_id) {
            return Err(Error::Invalid(format!("node already exists: {new_id}")));
        }
        let new_children: Vec<NodeId> = src
            .children
            .iter()
            .map(|c| format!("{instance_root_id}__{c}"))
            .collect();
        let mut props = src.props;
        props.component_id = None;
        props.source_node_id = Some(src_id.clone());
        if is_root {
            props.instance_of = Some(component_id.to_owned());
            props.overrides = Some(BTreeMap::new());
            props.x = x;
            props.y = y;
        } else {
            props.instance_of = None;
            props.overrides = None;
        }
        created_nodes.push((
            new_id.clone(),
            Node {
                id: new_id,
                kind: src.kind,
                children: new_children,
                props,
            },
        ));
        for child_id in src.children.into_iter().rev() {
            stack.push((child_id, false));
        }
    }

    insert_child(document, parent_id, instance_root_id.to_owned(), None)?;
    for (id, node) in created_nodes {
        document.nodes.insert(id, node);
    }
    Ok(())
}

fn node_mut<'a>(document: &'a mut Document, id: &str) -> Result<&'a mut Node, Error> {
    document.nodes.get_mut(id).ok_or_else(|| missing_node(id))
}

fn missing_node(id: &str) -> Error {
    Error::Invalid(format!("missing node: {id}"))
}

fn insert_child(
    document: &mut Document,
    parent_id: &str,
    id: NodeId,
    index: Option<usize>,
) -> Result<(), Error> {
    let parent = node_mut(document, parent_id)?;
    if parent.kind != NodeKind::Frame {
        return Err(Error::Invalid(format!(
            "parent is not a frame: {parent_id}"
        )));
    }
    let index = index.unwrap_or(parent.children.len());
    if index > parent.children.len() {
        return Err(Error::Invalid(format!(
            "child index out of bounds: {index}"
        )));
    }
    parent.children.insert(index, id);
    Ok(())
}
