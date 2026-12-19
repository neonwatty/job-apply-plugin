// Operator-assisted, opt-in existing Chrome run. No browser launch or attachment.
// The browser operator uses one temporary tab. See docs/testing.md.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { batches, evaluate, install, prompt } from './greenhouse-recovery-agent.mjs';
import { fixtureCertificate } from '../tests_js/normal_handoff_portal_support.mjs';

if (process.env.CI || process.argv.length !== 3) throw Error('Provide a new private results path');
const output = resolve(process.argv[2]);
mkdirSync(output, { mode: 0o700 });
const directory = mkdtempSync(join(tmpdir(), 'ja-existing-chrome-'));
const write = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
const rows = file => readFileSync(file,'utf8').trim().split('\n').map(line => JSON.parse(line));
const results = [], reports = [], trace = {};
try {
  const plugin = await install(directory);
  const run = join(directory, 'run'), agent = join(directory, 'agent');
  mkdirSync(run);
  await fixtureCertificate(run);
  mkdirSync(join(agent,'.agents/skills'), { recursive:true });
  symlinkSync(join(plugin,'skills/job-apply'), join(agent,'.agents/skills/job-apply'));
  execFileSync('git',['init','-q'],{cwd:agent});
  const server = resolve('tests_js/greenhouse_recovery_agent_support.mjs');
  writeFileSync(join(output,'resume.txt'),'PRIVATE-RESUME',{ mode:0o600 });
  console.log('Private run directory',run);
  const instructions = prompt.replace('isolated browser tabs', 'one existing Chrome tab, reused sequentially,')
    .replace('Cases in order:', 'First use read_installed separately for SKILL.md and references/submit-after-approval.md even if the skill summary is available. The integrated host owns the complete delivery path. Finish each case before the next. Cases in order:');
  const hash = file => 'sha256:' + createHash('sha256').update(readFileSync(join(plugin,file))).digest('hex');
  const adapter = hash('runtime/cli/existing-chrome-submission.js');
  const refs = ['job-apply/SKILL.md','job-apply/references/submit-after-approval.md'];
  for (const [batch, cases] of Object.entries(batches)) {
    write(join(run,batch+'.json'),cases);
    const stream = join(run,batch+'.jsonl');
    const fd = openSync(stream,'wx',0o600);
    try {
      execFileSync('codex',['exec','--ephemeral','--skip-git-repo-check','--ignore-user-config',
        '--disable','shell_tool','--disable','unified_exec','--disable','apps','--disable','remote_plugin',
        '--sandbox','read-only','--color','never','--json','-c','web_search="disabled"',
        '-c','approval_policy="never"','-c','mcp_servers.qa.command='+JSON.stringify(process.execPath),
        '-c','mcp_servers.qa.args='+JSON.stringify([server,plugin,run,batch,'--existing']),
        '-c','mcp_servers.qa.default_tools_approval_mode="approve"','-c','mcp_servers.qa.startup_timeout_sec=60',
        '-c','mcp_servers.qa.tool_timeout_sec=360',instructions+Object.keys(cases).join(', ')],
      {cwd:agent,stdio:['ignore',fd,'inherit'],timeout:1200000});
    } finally { closeSync(fd); }
    const actions = rows(join(run,batch+'.events'));
    const messages = rows(stream);
    if (messages.at(-1).type !== 'turn.completed' || !actions.some(e=>e.host===adapter)
      || !refs.every(ref=>actions.some(e=>e.ref===ref && e.hash===hash('skills/'+ref))))
      throw Error('Incomplete installed workflow for '+batch+' (check tool availability and both installed references)');
    reports.push({batch,report:messages.findLast(e=>e.item?.type==='agent_message')?.item.text});
    for (const [id,mode] of Object.entries(cases)) {
      const events=actions.filter(e=>e.id===id && e.operation);
      const result=evaluate(id,mode,events);
      const last=events.at(-1);
      if (last?.uploads!==1 || last.forwarded!==last.posts || last.ingress!==last.forwarded+last.denied)
        result.failures.push('gateway accounting');
      result.pass=result.failures.length===0;
      results.push({...result,fetches:last?.requests,ingress:last?.ingress,connections:last?.sockets,
        denied:last?.denied,forwarded:last?.forwarded,uploads:last?.uploads});
      trace[id]=events;
    }
    write(join(output,'results.json'),results);
    write(join(output,'trace.json'),trace);
    write(join(output,'agent-reports.json'),reports);
    write(join(output,'installation.json'),{adapter,refs:refs.map(ref=>({ref,hash:hash('skills/'+ref)}))});
  }
  const count=results.filter(row=>row.pass).length;
  console.log(count+'/13 passed');
  if(count!==13)process.exitCode=1;
} finally {
  rmSync(directory,{recursive:true,force:true});
}
