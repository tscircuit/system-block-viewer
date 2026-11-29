import type {
  CircuitJson,
  SourceComponentBase,
  SystemBlockComponent,
  SystemBlockGroup,
} from "circuit-json"

export interface SystemBlockAssociatedComponent {
  pcb_component_id: string
  source_component_id: string
  refdes: string
  manufacturer_part_number?: string
}

/** Explicit component selections take precedence over a containing subcircuit. */
export function getAssociatedComponents(
  circuitJson: CircuitJson,
  block: SystemBlockComponent | SystemBlockGroup,
): SystemBlockAssociatedComponent[] {
  const sourcesById: Record<string, SourceComponentBase> = {}
  for (const element of circuitJson) {
    if (element.type === "source_component") {
      sourcesById[element.source_component_id] = element
    }
  }
  const ids = new Set(block.pcb_component_ids ?? [])
  if (!block.pcb_component_ids && block.pcb_group_id) {
    const groups = circuitJson.filter((e) => e.type === "pcb_group")
    const group = groups.find((e) => e.pcb_group_id === block.pcb_group_id)
    const sourceGroupIds = new Set(group ? [group.source_group_id] : [])
    const subcircuitIds = new Set(
      group?.subcircuit_id ? [group.subcircuit_id] : [],
    )
    const sourceGroups = circuitJson.filter((e) => e.type === "source_group")
    for (const entry of sourceGroups) {
      if (sourceGroupIds.has(entry.source_group_id) && entry.subcircuit_id) {
        subcircuitIds.add(entry.subcircuit_id)
      }
    }
    // Follow logical hierarchy, never placement-relative group references.
    let expanded = true
    while (expanded) {
      expanded = false
      for (const child of sourceGroups) {
        const matchesParentGroup =
          Boolean(child.parent_source_group_id) &&
          sourceGroupIds.has(child.parent_source_group_id ?? "")
        const matchesParentSubcircuit =
          Boolean(child.parent_subcircuit_id) &&
          subcircuitIds.has(child.parent_subcircuit_id ?? "")
        if (matchesParentGroup || matchesParentSubcircuit) {
          if (!sourceGroupIds.has(child.source_group_id)) {
            sourceGroupIds.add(child.source_group_id)
            expanded = true
          }
          if (child.subcircuit_id && !subcircuitIds.has(child.subcircuit_id)) {
            subcircuitIds.add(child.subcircuit_id)
            expanded = true
          }
        }
      }
    }
    const pcbGroupIds = new Set(group ? [block.pcb_group_id] : [])
    for (const candidate of groups) {
      const inHierarchy =
        sourceGroupIds.has(candidate.source_group_id) ||
        (Boolean(candidate.subcircuit_id) &&
          subcircuitIds.has(candidate.subcircuit_id ?? ""))
      if (inHierarchy) {
        pcbGroupIds.add(candidate.pcb_group_id)
        for (const id of candidate.pcb_component_ids) ids.add(id)
      }
    }
    for (const component of circuitJson) {
      if (component.type !== "pcb_component") continue
      const source = sourcesById[component.source_component_id]
      const inPcbGroup =
        Boolean(component.pcb_group_id) &&
        pcbGroupIds.has(component.pcb_group_id ?? "")
      const inPcbSubcircuit =
        Boolean(component.subcircuit_id) &&
        subcircuitIds.has(component.subcircuit_id ?? "")
      const inSourceGroup =
        Boolean(source?.source_group_id) &&
        sourceGroupIds.has(source?.source_group_id ?? "")
      const inSourceSubcircuit =
        Boolean(source?.subcircuit_id) &&
        subcircuitIds.has(source?.subcircuit_id ?? "")
      if (
        inPcbGroup ||
        inPcbSubcircuit ||
        inSourceGroup ||
        inSourceSubcircuit
      ) {
        ids.add(component.pcb_component_id)
      }
    }
  }
  const seen = new Set<string>()
  return circuitJson
    .flatMap((e) => {
      if (
        e.type !== "pcb_component" ||
        !ids.has(e.pcb_component_id) ||
        seen.has(e.source_component_id)
      )
        return []
      const source = sourcesById[e.source_component_id]
      if (!source) return []
      seen.add(e.source_component_id)
      return [
        {
          pcb_component_id: e.pcb_component_id,
          source_component_id: source.source_component_id,
          refdes: source.name,
          manufacturer_part_number: source.manufacturer_part_number,
        },
      ]
    })
    .sort((a, b) =>
      a.refdes.localeCompare(b.refdes, undefined, { numeric: true }),
    )
}
