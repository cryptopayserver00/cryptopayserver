function hasApiKeyPermission(permissions: string | undefined, requiredId: number): boolean {
  if (!permissions) return false
  return permissions
    .split(',')
    .map((p) => p.trim())
    .includes(String(requiredId))
}

export function agentCanViewInvoices(permissions: string | undefined): boolean {
  return (
    hasApiKeyPermission(permissions, 1) ||
    hasApiKeyPermission(permissions, 2) ||
    hasApiKeyPermission(permissions, 3)
  )
}

export function agentCanCreateInvoice(permissions: string | undefined): boolean {
  return hasApiKeyPermission(permissions, 2)
}
