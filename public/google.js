// Volta do login do Google (quando o app não pode abrir a janelinha do Google).
// Guarda o acesso só nesta aba/janela (sessionStorage) e volta para o PTKash.
(function () {
  var p = new URLSearchParams(location.hash.slice(1))
  var esperado = null
  try { esperado = sessionStorage.getItem('ptkash:google-estado'); sessionStorage.removeItem('ptkash:google-estado') } catch (e) { }
  var volta = { erro: p.get('error') || '' }
  if (p.get('access_token') && esperado && p.get('state') === esperado) {
    volta.token = { valor: p.get('access_token'), expira: Date.now() + Number(p.get('expires_in') || 3600) * 1000 }
  } else if (!volta.erro) volta.erro = 'resposta_invalida'
  try { sessionStorage.setItem('ptkash:google-volta', JSON.stringify(volta)) } catch (e) { }
  location.replace('/')
})()
