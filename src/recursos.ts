/**
 * Recursos ainda em teste (tarefas, rotinas, metas, Minha semana): aparecem só na prévia (build `single`).
 * No site oficial ficam escondidos até o Patrick liberar. Para liberar um recurso, tire a condição dele no código.
 * `VITE_OFICIAL=1 npm run build:single` gera a prévia como o site oficial (para testar sem login).
 */
export const EM_TESTE = import.meta.env.MODE === 'single' && !import.meta.env.VITE_OFICIAL
