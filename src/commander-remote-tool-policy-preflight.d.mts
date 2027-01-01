export function validateRemoteToolArgs(tool: string, args: unknown): boolean;
export type LinuxNativeProfile = 'linux-native-v1'|'linux-native-v2'|'linux-native-v3';
export type LinuxPersistentScope = {authorized_roots:string[];constraints:{
 access_boundary:'confined_roots'|'native_local_machine';native_policy_digest:string;confirmation_mode:'persistent_scoped_effect_v1';scope_digest:string
}};
export function linuxNativeProfileSchema(tool: string, profile: LinuxNativeProfile): Record<string, unknown>|null;
export function validateLinuxNativeToolArgs(tool: string, args: unknown, profile: LinuxNativeProfile): boolean;
