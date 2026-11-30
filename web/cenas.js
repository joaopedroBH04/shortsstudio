// Abas da Biblioteca (Projetos | Skills | Guia), usadas pelas três telas.
// A antiga galeria "Cenas" virou a tela Skills (web/skillsBib.js); as prévias dos estilos aparecem nos cartões de Prompts.
import { h } from './api.js';

export const abasBiblioteca = (ativa) => h('div.cn-abas', [['projetos', '#/biblioteca', 'Projetos'], ['skills', '#/biblioteca/skills', 'Skills'], ['guia', '#/biblioteca/guia', 'Guia']]
  .map(([id, href, t]) => h(`a${id === ativa ? '.on' : ''}`, { href }, t)));
