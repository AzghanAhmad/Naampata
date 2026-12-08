import { Injectable } from "@nestjs/common";
import { PERMISSION_CATALOG } from "../common/constants/permissions";

@Injectable()
export class PermissionsService {
  /** The master permission list (AP 6.2), grouped for the "tick permissions" screen. */
  catalogue() {
    const groups = new Map<string, { key: string; description: string }[]>();
    // The CSAM key is never offered to a custom role.
    const offered = PERMISSION_CATALOG.filter((p) => !/csam/i.test(p.key));
    for (const p of offered) {
      const list = groups.get(p.group) ?? [];
      list.push({ key: p.key, description: p.description });
      groups.set(p.group, list);
    }
    return { total: offered.length, groups: [...groups.entries()].map(([group, permissions]) => ({ group, permissions })) };
  }
}
