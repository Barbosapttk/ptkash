/**
 * Recursos ainda em teste (tarefas, rotinas, metas, Minha semana): aparecem só na prévia (build `single`).
 * No site oficial ficam escondidos até o Patrick liberar. Para liberar um recurso, tire a condição dele no código.
 * `VITE_OFICIAL=1 npm run build:single` gera a prévia como o site oficial (para testar sem login).
 */
// Versão 1.2 liberada no site oficial em 22/12/2026: tudo o que estava atrás de EM_TESTE agora vale para todos.
// (As condições com EM_TESTE no código podem ser limpas aos poucos.)
export const EM_TESTE = true
/** Para o que ainda está em teste: verdadeiro só na prévia (build `single`). Use este nos recursos novos. */
export const PREVIA = import.meta.env.MODE === 'single' && !import.meta.env.VITE_OFICIAL
