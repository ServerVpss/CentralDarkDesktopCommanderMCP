export type PresenceDevice = { device_id: string; device_name: string; status: "online" | "offline" | "unknown" };

// Count account bindings, not physical computers. Conflicting observations stay unknown.
export function accountDevicePresence<T extends PresenceDevice>(input: readonly T[]) {
  const unique = new Map<string, T>();
  for (const item of input) {
    const key = item.device_id.toLowerCase();
    const previous = unique.get(key);
    if (!previous) unique.set(key, item);
    else if (previous.status !== item.status) unique.set(key, { ...previous, status: "unknown" });
  }
  const devices = [...unique.values()];
  const nameKey = (item: T) => item.device_name.trim().toLowerCase();
  const labelFor = (item: T) => {
    const sameName = devices.filter(other => nameKey(other) === nameKey(item));
    if (sameName.length < 2) return item.device_name;
    const short = item.device_id.slice(-8);
    const suffix = sameName.filter(other => other.device_id.slice(-8) === short).length > 1 ? item.device_id : short;
    return item.device_name + " · " + suffix;
  };
  return { devices, total: devices.length, online: devices.filter(d => d.status === "online").length,
    offline: devices.filter(d => d.status === "offline").length, unknown: devices.filter(d => d.status === "unknown").length, labelFor };
}
