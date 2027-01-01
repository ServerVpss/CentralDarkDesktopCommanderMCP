export function validateRemoteToolArgs(tool: string, args: unknown): boolean;
export type LinuxNativeProfile = 'linux-native-v1'|'linux-native-v2';
export function linuxNativeProfileSchema(tool: string, profile: LinuxNativeProfile): Record<string, unknown>|null;
export function validateLinuxNativeToolArgs(tool: string, args: unknown, profile: LinuxNativeProfile): boolean;
