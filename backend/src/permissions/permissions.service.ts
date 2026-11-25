import { Injectable } from "@nestjs/common";
import { PERMISSION_CATALOG } from "../common/constants/permissions";

@Injectable()
export class PermissionsService {
  /** The master permission list (AP 6.2), grouped for the "tick permissions" screen. */
  catalogue() {
    const groups = new Map<string, { key: string; description: string }[]>();
    for (const p of PERMISSION_CATALOG) {
      const list = groups.get(p.group) ?? [];
      list.push({ key: p.key, description: p.description });
      groups.set(p.group, list);
    }
    return { total: PERMISSION_CATALOG.length, groups: [...groups.entries()].map(([group, permissions]) => ({ group, permissions })) };
  }
}
