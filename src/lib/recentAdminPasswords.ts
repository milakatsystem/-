const recentPasswords = new Map<string, string>()

export function rememberRecentAdminPassword(username: string, password: string) {
  const key = username.trim().toLocaleLowerCase()
  if (key && password) recentPasswords.set(key, password)
}

export function getRecentAdminPassword(username: string) {
  return recentPasswords.get(username.trim().toLocaleLowerCase()) || ''
}
