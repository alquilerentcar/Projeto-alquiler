# Gera a chave da API da Strategia (user_api_hash) e copia para a área de transferência.
# A senha é pedida escondida e não fica salva; a chave não aparece na tela.
# Depois: cole (Ctrl+V) na Vercel como STRATEGIA_API_HASH. Não mande a chave por chat.
$ErrorActionPreference = 'Stop'
$usuario = Read-Host 'Usuário (ou e-mail) de login da Strategia'
$senhaSegura = Read-Host 'Senha da Strategia' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($senhaSegura)
try {
  $senha = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  $r = Invoke-RestMethod -Method Post -Uri 'https://app.strategiarastreamento.com.br/api/login' -Body @{ username = $usuario; email = $usuario; password = $senha }
} catch {
  Write-Host 'Não foi possível entrar. Confira o usuário e a senha da Strategia.' -ForegroundColor Red
  exit 1
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $senha = $null
}
if ($r.status -ne 1 -or -not $r.user_api_hash) { Write-Host 'A Strategia não devolveu a chave. Confira o login.' -ForegroundColor Red; exit 1 }
Set-Clipboard -Value $r.user_api_hash
Write-Host 'Chave copiada. Cole na Vercel como STRATEGIA_API_HASH (Production) e depois faça Redeploy.' -ForegroundColor Green
