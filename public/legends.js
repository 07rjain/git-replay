export const LEGEND_CATEGORIES = [
  { id: 'all', label: 'All legends' },
  { id: 'systems', label: 'Founders & Systems', accent: 'lime' },
  { id: 'web', label: 'Web & Frontend', accent: 'cobalt' },
  { id: 'infra', label: 'Backend & Infra', accent: 'hot' },
  { id: 'ai', label: 'AI & ML', accent: 'pink' },
];

export const OPEN_SOURCE_LEGENDS = [
  { user: 'torvalds', name: 'Linus Torvalds', work: 'Linux & Git', category: 'systems' },
  { user: 'gvanrossum', name: 'Guido van Rossum', work: 'Python', category: 'systems' },
  { user: 'BrendanEich', name: 'Brendan Eich', work: 'JavaScript & Brave', category: 'systems' },
  { user: 'ahejlsberg', name: 'Anders Hejlsberg', work: 'TypeScript', category: 'systems' },
  { user: 'matz', name: 'Yukihiro "Matz" Matsumoto', work: 'Ruby', category: 'systems' },
  { user: 'ry', name: 'Ryan Dahl', work: 'Node.js & Deno', category: 'systems' },
  { user: 'dhh', name: 'David Heinemeier Hansson', work: 'Ruby on Rails', category: 'infra' },
  { user: 'shykes', name: 'Solomon Hykes', work: 'Docker', category: 'systems' },
  { user: 'mitchellh', name: 'Mitchell Hashimoto', work: 'Vagrant, Terraform & Ghostty', category: 'infra' },
  { user: 'bagder', name: 'Daniel Stenberg', work: 'curl', category: 'systems' },
  { user: 'antirez', name: 'Salvatore Sanfilippo', work: 'Redis', category: 'systems' },
  { user: 'mxcl', name: 'Max Howell', work: 'Homebrew', category: 'systems' },
  { user: 'yyx990803', name: 'Evan You', work: 'Vue & Vite', category: 'web' },
  { user: 'rauchg', name: 'Guillermo Rauch', work: 'Next.js & Socket.io', category: 'web' },
  { user: 'gaearon', name: 'Dan Abramov', work: 'Redux & React', category: 'web' },
  { user: 'Rich-Harris', name: 'Rich Harris', work: 'Svelte & Rollup', category: 'web' },
  { user: 'sindresorhus', name: 'Sindre Sorhus', work: 'Awesome lists & npm packages', category: 'web' },
  { user: 'shadcn', name: 'shadcn', work: 'shadcn/ui', category: 'web' },
  { user: 'antfu', name: 'Anthony Fu', work: 'UnoCSS & Vitest', category: 'web' },
  { user: 't3dotgg', name: 'Theo Browne', work: 'create-t3-app & UploadThing', category: 'web' },
  { user: 'zenorocha', name: 'Zeno Rocha', work: 'React Email, clipboard.js & Dracula', category: 'web' },
  { user: 'mitsuhiko', name: 'Armin Ronacher', work: 'Flask', category: 'infra' },
  { user: 'tiangolo', name: 'Sebastián Ramírez', work: 'FastAPI', category: 'infra' },
  { user: 'simonw', name: 'Simon Willison', work: 'Datasette & LLM', category: 'ai' },
  { user: 'karpathy', name: 'Andrej Karpathy', work: 'nanoGPT & nanochat', category: 'ai' },
  { user: 'ggerganov', name: 'Georgi Gerganov', work: 'llama.cpp & whisper.cpp', category: 'ai' },
  { user: 'TimDettmers', name: 'Tim Dettmers', work: 'bitsandbytes', category: 'ai' },
  { user: 'danielhanchen', name: 'Daniel Han', work: 'Unsloth', category: 'ai' },
  { user: 'andrasbacsai', name: 'Andras Bacsai', work: 'Coolify & Jean', category: 'infra' },
  { user: 'joaomdmoura', name: 'João Moura', work: 'crewAI', category: 'ai' },
];

export function legendAvatarUrl(user) {
  return `https://github.com/${encodeURIComponent(user)}.png?size=96`;
}
