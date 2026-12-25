/** Which Supabase settings are safe to build into the app. Used by the app and by the build. */

/** The role inside an older style key (a JWT), if the text is one. */
function role(token: string): unknown {
  const parts = token.split('.');
  if (parts.length !== 3) return undefined;
  try {
    return (JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown }).role;
  } catch {
    return undefined;
  }
}

/** Only the public kinds are: a publishable key, or a JWT whose role is "anon". */
export function isPublicKey(key: string): boolean {
  return /^sb_publishable_[\w-]+$/.test(key) || role(key) === 'anon';
}

const hasSecret = (value: string) =>
  /sb_secret_|service_role/i.test(value) || (value.match(/[\w-]+\.[\w-]+\.[\w-]*/g) ?? []).some((t) => role(t) === 'service_role');

function isAddress(value: string): boolean {
  if (/\s|sb_publishable_|eyJ[\w-]{4}/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

/** Why a build with these settings must stop, or null. The message never repeats a value. */
export function settingsProblem(url = '', key = ''): string | null {
  const settings = [['VITE_SUPABASE_URL', url.trim()], ['VITE_SUPABASE_ANON_KEY', key.trim()]] as const;
  for (const [name, value] of settings) {
    if (hasSecret(value)) return `${name} holds a secret key. Remove it, and use only the publishable key.`;
  }
  const [[, address], [, publicKey]] = settings;
  if (address && !isAddress(address)) return 'VITE_SUPABASE_URL must be blank, or an https address with no key in it.';
  if (publicKey && !isPublicKey(publicKey)) return 'VITE_SUPABASE_ANON_KEY is not a public key. Use the publishable key.';
  return null;
}
