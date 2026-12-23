import { COMPETENCIES } from '../competencies.js';

export const PROTOCOL = { Executor: ['task-execution', 'verification-before-completion'], Critic: ['task-critique', 'verification-before-completion'], Validator: ['task-validation', 'verification-before-completion'] };
export const ROLES = { Executor: 'Исполнитель', Critic: 'Критик', Validator: 'Валидатор' };
export const TARGETS = [...COMPETENCIES, { id: 'enrichment', name: 'Обогащение' }, { id: 'chats', name: 'Чаты СберЧата' }].flatMap(c => Object.entries(ROLES).map(([role, title]) => ({ key: `${c.id}:${role}`, boardId: c.id, role, label: `${c.name} · ${title}` })));

// Skills a role gets by default: the protocol ones plus what its catalog scenarios require.
export function defaultSkills(catalog, { boardId, role }) {
  const profile = catalog.profiles.find(p => p.boardId === boardId && p.role === role);
  const required = catalog.scenarios.filter(s => profile?.scenarioIds.includes(s.id)).flatMap(s => s.required);
  const extra = boardId === 'teamlead' && role === 'Executor' ? ['brainstorming', 'task-decomposition', 'writing-plans', 'task-feedback', 'ru-text'] : boardId === 'watch' && role === 'Executor' ? ['overwatch', 'task-feedback'] : boardId === 'chats' ? ['sberchat-analyst', 'gigacode-chat'] : [];
  return [...new Set([...PROTOCOL[role], 'browser-fallback', ...required, ...extra])];
}
// SKILL.md starts with a frontmatter holding the name and the description.
export function parseSkill(text) {
  if (!text.trim()) return { hint: 'Пока пусто' };
  const head = text.match(/^\s*---\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (!head) return { hint: 'Нет frontmatter: текст начинается с --- и полей name, description' };
  const field = key => head[1].match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))?.[1].trim();
  const id = field('name'), description = field('description');
  if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) return { hint: 'name: строчные латинские буквы, цифры и дефисы' };
  if (!description) return { hint: 'Заполните description: по нему агент решает, когда применять навык' };
  if (!head[2].trim()) return { hint: 'После frontmatter нужны сами шаги' };
  return { skill: { id, description, text }, hint: `Готово к созданию: ${id}` };
}
