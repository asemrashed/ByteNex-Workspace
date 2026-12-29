import { cpSync, rmSync } from 'node:fs';
rmSync('.agents/skills', { recursive: true, force: true });
cpSync('.claude/skills', '.agents/skills', { recursive: true });
console.log('Skills synced to .agents/skills');
