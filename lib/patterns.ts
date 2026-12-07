export const PATTERNS = [
  'Two Pointers', 'Sliding Window', 'Binary Search', 'Hash Map', 'Stack', 'Queue',
  'Monotonic Stack', 'Heap / Priority Queue', 'Trie', 'Graph BFS', 'Graph DFS',
  'Topological Sort', 'Union Find', 'Dynamic Programming', 'Backtracking',
  'Greedy', 'Divide and Conquer', 'Bit Manipulation', 'Math', 'Linked List',
  'Tree BFS', 'Tree DFS', 'Segment Tree', 'Prefix Sum', 'Matrix'
] as const;

export type Pattern = typeof PATTERNS[number];

export const patternColors: Record<Pattern, string> = {
  'Two Pointers': 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  'Sliding Window': 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20',
  'Binary Search': 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20',
  'Hash Map': 'bg-teal-500/10 text-teal-500 border-teal-500/20',
  'Stack': 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  'Queue': 'bg-green-500/10 text-green-500 border-green-500/20',
  'Monotonic Stack': 'bg-lime-500/10 text-lime-500 border-lime-500/20',
  'Heap / Priority Queue': 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20',
  'Trie': 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  'Graph BFS': 'bg-orange-500/10 text-orange-500 border-orange-500/20',
  'Graph DFS': 'bg-orange-600/10 text-orange-600 border-orange-600/20',
  'Topological Sort': 'bg-red-500/10 text-red-500 border-red-500/20',
  'Union Find': 'bg-rose-500/10 text-rose-500 border-rose-500/20',
  'Dynamic Programming': 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  'Backtracking': 'bg-fuchsia-500/10 text-fuchsia-500 border-fuchsia-500/20',
  'Greedy': 'bg-pink-500/10 text-pink-500 border-pink-500/20',
  'Divide and Conquer': 'bg-sky-500/10 text-sky-500 border-sky-500/20',
  'Bit Manipulation': 'bg-slate-500/10 text-slate-500 border-slate-500/20',
  'Math': 'bg-gray-500/10 text-gray-500 border-gray-500/20',
  'Linked List': 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20',
  'Tree BFS': 'bg-emerald-600/10 text-emerald-600 border-emerald-600/20',
  'Tree DFS': 'bg-emerald-700/10 text-emerald-700 border-emerald-700/20',
  'Segment Tree': 'bg-violet-500/10 text-violet-500 border-violet-500/20',
  'Prefix Sum': 'bg-indigo-600/10 text-indigo-600 border-indigo-600/20',
  'Matrix': 'bg-blue-600/10 text-blue-600 border-blue-600/20',
};
