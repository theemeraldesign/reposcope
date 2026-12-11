/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  Activity, ArrowDownToLine, ArrowRight, BookOpen, Check, CheckCircle2, ChevronRight,
  CircleHelp, Clock3, ExternalLink, FileText, Filter, GitBranch, Github, LockKeyhole,
  LayoutDashboard, LogOut, Menu, Plus, Printer, RefreshCw, Search, Settings2, ShieldCheck, Sparkles, Star, X, Zap
} from 'lucide-react';

type Repo = { id: string; full_name: string; description: string | null; visibility: 'public' | 'private'; updated_at: string; default_branch?: string | null; is_archived?: boolean; last_synced_at?: string | null };
type Run = { id: string; repository_id: string; status: string; score: number | null; findings: any[]; score_breakdown: Record<string, any>; error_code: string | null; created_at: string; completed_at: string | null };
type Report = { id: string; repository_id: string; analysis_run_id: string | null; title: string; visibility: 'private' | 'public'; report_data: Record<string, any>; created_at: string };
type Page = 'overview' | 'repositories' | 'activity' | 'reports' | 'settings' | 'help';
const pagePaths: Record<Page, string> = { overview: '/', repositories: '/repos', activity: '/activities', reports: '/reports', settings: '/settings', help: '/help' };
function pageFromPath(path: string): Page { return (Object.entries(pagePaths).find(([, route]) => route === path)?.[0] as Page) || 'overview'; }

const logo = 'https://res.cloudinary.com/egxajbjx/image/upload/v1797008565/1001846715.png';

export default function Dashboard({ supabase, session, repos, runAnalysis, connectGithub, githubBusy, githubConnected, githubError, analysisNotice }: {
  supabase: SupabaseClient; session: Session; repos: Repo[]; runAnalysis: (id: string) => Promise<void>;
  connectGithub: () => Promise<void>; githubBusy: boolean; githubConnected: boolean; githubError: string; analysisNotice: string;
}) {
  const [page, setPage] = useState<Page>(() => pageFromPath(window.location.pathname));
  const [runs, setRuns] = useState<Run[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profile, setProfile] = useState({ display_name: '', avatar_url: '' });
  const [installations, setInstallations] = useState<any[]>([]);

  const loadWorkspace = useCallback(async () => {
    const [runResult, reportResult, profileResult, installationResult, snapshotResult] = await Promise.all([
      supabase.from('analysis_runs').select('id,repository_id,status,score,findings,score_breakdown,error_code,created_at,completed_at').order('created_at', { ascending: false }).limit(150),
      supabase.from('reports').select('id,repository_id,analysis_run_id,title,visibility,report_data,created_at').order('created_at', { ascending: false }),
      supabase.from('profiles').select('display_name,avatar_url').eq('id', session.user.id).maybeSingle(),
      supabase.from('github_installations').select('id,installation_id,account_login,account_type,created_at').eq('user_id', session.user.id),
      supabase.from('repository_snapshots').select('repository_id,stars_count,forks_count,open_issues_count,captured_at').order('captured_at', { ascending: false }).limit(300)
    ]);
    if (runResult.error) setNotice('Could not load analysis history: ' + runResult.error.message);
    else setRuns((runResult.data ?? []) as Run[]);
    if (!reportResult.error) setReports((reportResult.data ?? []) as Report[]);
    if (!profileResult.error && profileResult.data) setProfile({ display_name: profileResult.data.display_name ?? '', avatar_url: profileResult.data.avatar_url ?? '' });
    if (!installationResult.error) setInstallations(installationResult.data ?? []);
    if (!snapshotResult.error) {
      setSnapshots((snapshotResult.data ?? []) as any[]);
    }
  }, [supabase, session.user.id]);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);
  useEffect(() => { const syncRoute = () => setPage(pageFromPath(window.location.pathname)); window.addEventListener('popstate', syncRoute); return () => window.removeEventListener('popstate', syncRoute); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => {
      supabase.from('analysis_runs').select('id,repository_id,status,score,findings,score_breakdown,error_code,created_at,completed_at').order('created_at', { ascending: false }).limit(150)
        .then(({ data }) => { if (data) setRuns(data as Run[]); });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [supabase]);

  const repoById = useMemo(() => Object.fromEntries(repos.map(r => [r.id, r])), [repos]);
  const latestByRepo = useMemo(() => {
    const result: Record<string, Run> = {};
    for (const run of runs) if (!result[run.repository_id]) result[run.repository_id] = run;
    return result;
  }, [runs]);
  const completed = runs.filter(r => r.status === 'completed');
  const latestCompletedByRepo = useMemo(() => {
    const result: Record<string, Run> = {};
    for (const run of completed) if (!result[run.repository_id]) result[run.repository_id] = run;
    return Object.values(result);
  }, [runs]);
  const averageScore = latestCompletedByRepo.length ? Math.round(latestCompletedByRepo.reduce((n, r) => n + Number(r.score ?? 0), 0) / latestCompletedByRepo.length) : null;
  const latestSnapshots = useMemo(() => {
    const latest: Record<string, any> = {};
    for (const item of snapshots) if (!latest[item.repository_id]) latest[item.repository_id] = item;
    return latest;
  }, [snapshots]);
  const stars = Object.values(latestSnapshots).reduce((n: number, s: any) => n + Number(s.stars_count ?? 0), 0);
  const runsByRepo = useMemo(() => { const grouped: Record<string, Run[]> = {}; for (const run of runs) if (run.status === 'completed') (grouped[run.repository_id] ||= []).push(run); return grouped; }, [runs]);
  const filteredRepos = repos.filter(r => r.full_name.toLowerCase().includes(query.toLowerCase()));
  const filteredRuns = runs.filter(r => (statusFilter === 'all' || r.status === statusFilter) && (repoById[r.repository_id]?.full_name ?? '').toLowerCase().includes(query.toLowerCase()));

  function navigate(next: Page) { if (window.location.pathname !== pagePaths[next]) window.history.pushState({}, '', pagePaths[next]); setPage(next); setMobileOpen(false); setQuery(''); setNotice(''); window.scrollTo({ top: 0, behavior: 'auto' }); }
  async function saveProfile(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setNotice('');
    const { error } = await supabase.from('profiles').upsert({ id: session.user.id, display_name: profile.display_name.trim() || null, avatar_url: profile.avatar_url.trim() || null, updated_at: new Date().toISOString() });
    setBusy(false); setNotice(error ? error.message : 'Profile settings saved.');
  }
  async function createReport(run: Run) {
    const repo = repoById[run.repository_id];
    if (!repo) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.from('reports').insert({
      repository_id: run.repository_id, analysis_run_id: run.id, owner_id: session.user.id,
      title: repo.full_name + ' · Repository health report',
      visibility: 'private',
      report_data: { score: run.score, findings: run.findings, score_breakdown: run.score_breakdown, completed_at: run.completed_at, generated_at: new Date().toISOString() }
    });
    setBusy(false);
    if (error) setNotice('Could not create report: ' + error.message);
    else { setNotice('Report created and saved privately.'); await loadWorkspace(); navigate('reports'); }
  }
  async function deleteReport(id: string) {
    if (!window.confirm('Delete this report permanently?')) return;
    const { error } = await supabase.from('reports').delete().eq('id', id);
    setNotice(error ? error.message : 'Report deleted.');
    if (!error) setReports(current => current.filter(r => r.id !== id));
  }

  async function toggleReportShare(report: Report) {
    setBusy(true); setNotice('');
    try {
      const response = await fetch('https://reposcope-api.reposcope.workers.dev/v1/reports/' + report.id + '/share', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: report.visibility !== 'public' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update report sharing.');
      if (result.shared && result.url) {
        try { await navigator.clipboard.writeText(result.url); setNotice('Share link created and copied. Anyone with the link can view this report.'); }
        catch { window.prompt('Copy your report link', result.url); setNotice('Share link created. Anyone with the link can view this report.'); }
        setReports(current => current.map(item => item.id === report.id ? { ...item, visibility: 'public' } : item));
      } else {
        setReports(current => current.map(item => item.id === report.id ? { ...item, visibility: 'private' } : item));
        setNotice('Sharing revoked. The old link no longer works.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not update report sharing.');
    } finally { setBusy(false); }
  }
  function downloadReport(report: Report) {
    const blob = new Blob([JSON.stringify(report.report_data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json'; anchor.click(); URL.revokeObjectURL(url);
  }

  function printReport(report: Report) {
    const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
    const data = report.report_data || {};
    const dimensions = Object.entries(data.score_breakdown || {}) as [string, any][];
    const findings = Array.isArray(data.findings) ? data.findings : [];
    const dimensionRows = dimensions.map(([key, item]) => `<tr><td>${escapeHtml(key.replace(/_/g, ' '))}</td><td>${item?.score == null ? 'Not assessed' : escapeHtml(item.score + '/100')}</td><td>${escapeHtml(item?.status || 'available')}</td><td>${escapeHtml(JSON.stringify(item?.evidence || {}))}</td></tr>`).join('');
    const findingRows = findings.length ? findings.map((item: any) => `<article class="finding"><span class="severity">${escapeHtml(item.severity || 'info')}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.detail)}</p></article>`).join('') : '<p>No findings recorded for this analysis.</p>';
    const win = window.open('', '_blank');
    if (!win) { setNotice('Allow pop-ups to open the printable report.'); return; }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(report.title)}</title><style>
      *{box-sizing:border-box}body{font:15px/1.6 Arial,sans-serif;color:#18342a;margin:0;padding:40px;background:#f5f8f6}
      main{max-width:900px;margin:auto;background:white;padding:44px;border:1px solid #e0e9e3;border-radius:18px}
      header{display:flex;justify-content:space-between;gap:20px;align-items:center;border-bottom:1px solid #e5ece7;padding-bottom:22px}
      .brand{font-weight:800;color:#16734e;letter-spacing:.02em}.meta{color:#65776d;font-size:12px}
      h1{font-size:30px;line-height:1.2;margin:30px 0 8px}.score{font-size:44px;font-weight:800;color:#16734e;margin:18px 0}
      h2{font-size:18px;margin:32px 0 12px}.summary{color:#5d7065}
      table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:10px;border-bottom:1px solid #e7eee9;vertical-align:top}th{background:#f3f7f4}
      td:last-child{max-width:360px;overflow-wrap:anywhere}.finding{padding:14px 0;border-bottom:1px solid #e7eee9}.finding h3{margin:5px 0;font-size:15px}.finding p{margin:0;color:#5d7065}
      .severity{font-size:10px;text-transform:uppercase;font-weight:700;color:#16734e}.actions{margin:0 0 24px;text-align:right}
      button{border:0;background:#16734e;color:white;border-radius:8px;padding:10px 16px;font-weight:700}
      @media print{body{background:white;padding:0}main{border:0;padding:0;max-width:none}.actions{display:none}tr,.finding{break-inside:avoid}}
      </style></head><body><main><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div>
      <header><div class="brand">RepoScope</div><div class="meta">PRIVATE REPOSITORY REPORT<br>Generated ${escapeHtml(new Date(report.created_at).toLocaleString())}</div></header>
      <h1>${escapeHtml(report.title)}</h1><p class="summary">Repository health assessment based on available GitHub evidence.</p>
      <div class="score">${data.score == null ? 'Score unavailable' : escapeHtml(Math.round(Number(data.score)) + ' / 100')}</div>
      <h2>Assessment dimensions</h2><table><thead><tr><th>Dimension</th><th>Score</th><th>Evidence status</th><th>Evidence</th></tr></thead><tbody>${dimensionRows || '<tr><td colspan="4">No score breakdown recorded.</td></tr>'}</tbody></table>
      <h2>Findings and recommendations</h2>${findingRows}
      <p class="meta">RepoScope scores are heuristic indicators. They are not a security certification or a measure of developer skill.</p>
      </main></body></html>`);
    win.document.close();
    win.focus();
  }
  const pageTitles: Record<Page, string> = { overview: 'Overview', repositories: 'Repositories', activity: 'Activity', reports: 'Reports', settings: 'Settings', help: 'Help centre' };

  return <div className={sidebarCollapsed ? "rs-shell sidebar-collapsed" : "rs-shell"}>
    <aside className={mobileOpen ? 'rs-sidebar open' : 'rs-sidebar'}>
      <a className="rs-brand rs-brand-lockup" href="/" aria-label="RepoScope home"><img src={logo} alt=""/><span className="rs-wordmark">RepoScope</span></a>
      <div className="rs-workspace-label">WORKSPACE</div>
      <nav className="rs-nav">
        <NavItem active={page === 'overview'} icon={<LayoutDashboard />} label="Overview" onClick={() => navigate('overview')} />
        <NavItem active={page === 'repositories'} icon={<GitBranch />} label="Repositories" count={repos.length} onClick={() => navigate('repositories')} />
        <NavItem active={page === 'activity'} icon={<Activity />} label="Activity" onClick={() => navigate('activity')} />
        <NavItem active={page === 'reports'} icon={<BookOpen />} label="Reports" count={reports.length} onClick={() => navigate('reports')} />
      </nav>
      <div className="rs-sidebar-bottom">
        <NavItem active={page === 'settings'} icon={<Settings2 />} label="Settings" onClick={() => navigate('settings')} />
        <NavItem active={page === 'help'} icon={<CircleHelp />} label="Help centre" onClick={() => navigate('help')} />
        <div className="rs-account">
          <span className="rs-avatar">{(profile.display_name || session.user.email || 'U').slice(0,1).toUpperCase()}</span>
          <span className="rs-account-copy"><strong>{profile.display_name || 'Your account'}</strong><small>{session.user.email}</small></span>
          <button className="rs-icon-button" title="Sign out" onClick={() => supabase.auth.signOut()}><LogOut size={16}/></button>
        </div>
      </div>
    </aside>
    {mobileOpen && <button className="rs-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
    <main className="rs-main">
      <header className="rs-topbar">
        <a className="rs-topbar-brand rs-brand-lockup" href="/" aria-label="RepoScope home"><img src={logo} alt=""/><span className="rs-wordmark">RepoScope</span></a>
        <div className="rs-breadcrumb"><span>Workspace</span><ChevronRight size={14}/><strong>{pageTitles[page]}</strong></div>
        <button className="rs-icon-button rs-menu-toggle" onClick={() => { if (window.matchMedia("(max-width: 760px)").matches) setMobileOpen(true); else setSidebarCollapsed(value => !value); }} aria-label="Toggle navigation" title="Toggle navigation"><Menu size={19}/></button>
      </header>
      <div className="rs-content">
        {(githubConnected || githubError || analysisNotice || notice) && <div className={githubError || (notice && /could not|error/i.test(notice)) ? 'rs-alert error' : 'rs-alert'} role="status">{githubConnected && <CheckCircle2 size={16}/>}<span>{githubConnected ? 'GitHub connected. Your repositories are ready.' : githubError || analysisNotice || notice}</span><button onClick={() => {setNotice('');}}><X size={15}/></button></div>}
        {page === 'overview' && <Overview repos={repos} runs={runs} snapshots={snapshots} stars={stars} averageScore={averageScore} latestCompletedRuns={latestCompletedByRepo} latestByRepo={latestByRepo} repoById={repoById} navigate={navigate} connectGithub={connectGithub} githubBusy={githubBusy} runAnalysis={runAnalysis} busy={busy} />}
        {page === 'repositories' && <section className="rs-page">
          <PageHeading eyebrow="YOUR CODEBASES" title="Repositories" description="Search, inspect and run fresh health analyses across your connected GitHub projects." action={<button className="rs-primary" onClick={connectGithub} disabled={githubBusy}><Plus size={16}/>{githubBusy ? 'Opening GitHub…' : 'Connect GitHub'}</button>} />
          <div className="rs-toolbar"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search repositories by name or owner"/></div>
          {filteredRepos.length ? <div className="rs-repo-grid">{filteredRepos.map(repo => <RepoCard key={repo.id} repo={repo} run={latestByRepo[repo.id]} history={runsByRepo[repo.id] || []} snapshot={latestSnapshots[repo.id]} onAnalyse={() => runAnalysis(repo.id)} busy={busy} onReport={() => latestByRepo[repo.id] && createReport(latestByRepo[repo.id])}/>)}</div> : <Empty icon={<GitBranch/>} title={query ? 'No repositories match' : 'No repositories connected'} text={query ? 'Try another search term.' : 'Connect your GitHub account to sync repositories into this workspace.'} action={!query && <button className="rs-primary" onClick={connectGithub}><Github size={16}/> Connect GitHub</button>} />}
        </section>}
        {page === 'activity' && <section className="rs-page">
          <PageHeading eyebrow="WORKSPACE TIMELINE" title="Activity" description="A live history of repository analyses and their outcomes." action={<button className="rs-secondary" onClick={loadWorkspace}><RefreshCw size={15}/> Refresh</button>} />
          <div className="rs-toolbar"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter activity by repository"/><Filter size={15}/><select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="queued">Queued</option><option value="running">Running</option><option value="completed">Completed</option><option value="failed">Failed</option></select></div>
          <div className="rs-panel"><div className="rs-table-head"><span>ANALYSIS</span><span>STATUS</span><span>SCORE</span><span>STARTED</span><span/></div>
            {filteredRuns.length ? filteredRuns.map(run => <div className="rs-activity-item" key={run.id}><div className="rs-activity-row"><div><strong>{repoById[run.repository_id]?.full_name ?? 'Repository'}</strong><small>{run.id.slice(0,8)} · {run.findings?.length ?? 0} findings</small></div><Status status={run.status}/><strong>{run.score == null ? '—' : Math.round(Number(run.score)) + '/100'}</strong><span>{new Date(run.created_at).toLocaleString()}</span><button className="rs-text-button" onClick={() => run.status === 'completed' && createReport(run)} disabled={run.status !== 'completed' || busy}>Create report <ArrowRight size={14}/></button></div><details className="rs-activity-details"><summary>Inspect analysis details <ChevronRight size={14}/></summary><div className="rs-activity-detail-body"><p><strong>Run ID:</strong> {run.id}</p><p><strong>Started:</strong> {new Date(run.created_at).toLocaleString()}</p><p><strong>Completed:</strong> {run.completed_at ? new Date(run.completed_at).toLocaleString() : 'Not completed'}</p>{run.error_code && <p className="rs-activity-error"><strong>Error code:</strong> {run.error_code}</p>}<h4>Score breakdown</h4>{Object.entries(run.score_breakdown || {}).length ? Object.entries(run.score_breakdown).map(([key,value]:[string,any]) => <div className="rs-report-dimension" key={key}><span>{key.replace(/_/g,' ')}</span><strong>{value?.score == null ? 'Not assessed' : Math.round(Number(value.score)) + '/100'}</strong><small>{value?.status || 'Evidence recorded'}</small>{value?.evidence && <p>{typeof value.evidence === 'string' ? value.evidence : JSON.stringify(value.evidence)}</p>}</div>) : <p>No score breakdown was saved.</p>}<h4>Findings</h4>{run.findings?.length ? run.findings.map((finding:any,index:number) => <div className="rs-report-finding" key={index}><span>{String(finding.severity || 'info').toUpperCase()}</span><strong>{finding.title || 'Untitled finding'}</strong><p>{finding.detail || finding.description || 'No additional detail was recorded.'}</p>{finding.recommendation && <small>Recommended action: {finding.recommendation}</small>}</div>) : <p>No findings recorded for this run.</p>}</div></details></div>) : <Empty icon={<Activity/>} title="No activity yet" text="Your analysis runs will appear here as soon as you inspect a repository." />}
          </div>
        </section>}
        {page === 'reports' && <section className="rs-page">
          <PageHeading eyebrow="SAVED INSIGHTS" title="Reports" description="Private, exportable records of your repository health analyses." />
          {reports.length ? <div className="rs-report-grid">{reports.map(report => <article className="rs-report-card" key={report.id}><div className="rs-report-icon"><FileText size={20}/></div><div className="rs-report-meta"><span>{report.visibility === 'public' ? 'LINK ACCESS ENABLED' : 'PRIVATE REPORT'}</span><small>{new Date(report.created_at).toLocaleDateString()}</small></div><h3>{report.title}</h3><p>{repoById[report.repository_id]?.full_name ?? 'Repository'} · Score {report.report_data?.score ?? 'not available'}/100</p><details className="rs-report-details"><summary>View full report <ChevronRight size={14}/></summary><div className="rs-report-detail-body"><div className="rs-report-detail-score"><strong>{report.report_data?.score == null ? 'Not scored' : Math.round(Number(report.report_data.score)) + '/100'}</strong><span>Repository health score</span></div><h4>Assessment dimensions</h4>{Object.entries(report.report_data?.score_breakdown || {}).length ? Object.entries(report.report_data.score_breakdown).map(([key,value]: [string,any]) => <div className="rs-report-dimension" key={key}><span>{key.replace(/_/g, ' ')}</span><strong>{value?.score == null ? 'Not assessed' : Math.round(Number(value.score)) + '/100'}</strong><small>{value?.status || 'Evidence recorded'}</small>{value?.evidence && <p>{typeof value.evidence === 'string' ? value.evidence : JSON.stringify(value.evidence)}</p>}</div>) : <p>No dimension breakdown was saved for this report.</p>}<h4>Findings and recommendations</h4>{Array.isArray(report.report_data?.findings) && report.report_data.findings.length ? report.report_data.findings.map((finding:any,index:number) => <div className="rs-report-finding" key={index}><span>{String(finding.severity || 'info').toUpperCase()}</span><strong>{finding.title || 'Untitled finding'}</strong><p>{finding.detail || finding.description || 'No additional detail was recorded.'}</p>{finding.recommendation && <small>Recommended action: {finding.recommendation}</small>}</div>) : <p>No findings were recorded for this analysis.</p>}</div></details><div className="rs-report-actions"><button className="rs-secondary" onClick={() => printReport(report)}><Printer size={15}/> Print / Save PDF</button><button className="rs-secondary" onClick={() => downloadReport(report)}><ArrowDownToLine size={15}/> Export JSON</button><button className="rs-secondary" onClick={() => toggleReportShare(report)} disabled={busy}>{report.visibility === "public" ? <><LockKeyhole size={15}/> Revoke link</> : <><ExternalLink size={15}/> Create share link</>}</button><button className="rs-danger-text" onClick={() => deleteReport(report.id)}>Delete</button></div></article>)}</div> : <Empty icon={<FileText/>} title="Your reports will live here" text="Complete an analysis, then create a report to save its score, findings and recommendations in your workspace." action={<button className="rs-secondary" onClick={() => navigate('activity')}>View analysis activity <ArrowRight size={15}/></button>} />}
        </section>}
        {page === 'settings' && <section className="rs-page">
          <PageHeading eyebrow="WORKSPACE PREFERENCES" title="Settings" description="Manage your profile, GitHub connection and account access." />
          <div className="rs-settings-grid">
            <form className="rs-panel rs-settings-card" onSubmit={saveProfile}><div className="rs-card-heading"><div className="rs-setting-icon"><Settings2 size={18}/></div><div><h2>Profile</h2><p>Update the details shown in your workspace.</p></div></div><label>Display name<input value={profile.display_name} onChange={e => setProfile(p => ({...p, display_name:e.target.value}))} placeholder="Your name"/></label><label>Avatar image URL<input value={profile.avatar_url} onChange={e => setProfile(p => ({...p, avatar_url:e.target.value}))} placeholder="https://…"/></label><label>Email address<input value={session.user.email ?? ''} readOnly/></label><button className="rs-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></form>
            <div className="rs-panel rs-settings-card"><div className="rs-card-heading"><div className="rs-setting-icon"><Github size={18}/></div><div><h2>GitHub connection</h2><p>Manage the GitHub App installation linked to this account.</p></div></div>{installations.length ? installations.map(item => <div className="rs-install-row" key={item.id}><span className="rs-github-avatar"><Github size={18}/></span><div><strong>{item.account_login}</strong><small>{item.account_type} account · Installation {item.installation_id}</small></div><Status status="connected"/></div>) : <div className="rs-inline-empty">No GitHub installation found.</div>}<button className="rs-secondary" onClick={connectGithub} disabled={githubBusy}><Plus size={15}/> Add or update installation</button></div>
            <div className="rs-panel rs-settings-card"><div className="rs-card-heading"><div className="rs-setting-icon"><ShieldCheck size={18}/></div><div><h2>Privacy and data</h2><p>Your connected repositories and reports are scoped to your account.</p></div></div><ul className="rs-check-list"><li><Check size={15}/> Private repositories remain private.</li><li><Check size={15}/> Reports are private by default.</li><li><Check size={15}/> GitHub access is managed through the GitHub App.</li></ul><a className="rs-inline-link" href="/privacy">Read privacy policy <ArrowRight size={14}/></a></div>
            <div className="rs-panel rs-settings-card"><div className="rs-card-heading"><div className="rs-setting-icon"><LogOut size={18}/></div><div><h2>Account session</h2><p>End your current RepoScope session on this device.</p></div></div><button className="rs-danger-button" onClick={() => supabase.auth.signOut()}><LogOut size={15}/> Sign out</button></div>
          </div>
        </section>}
        {page === 'help' && <section className="rs-page">
          <PageHeading eyebrow="WE'RE HERE TO HELP" title="Help centre" description="Quick answers and useful links for getting the most out of RepoScope." />
          <div className="rs-help-grid">
            <a className="rs-help-card" href="https://github.com/theemeraldesign/reposcope/blob/main/README.md" target="_blank" rel="noreferrer"><BookOpen/><h3>Documentation</h3><p>Read setup instructions, project capabilities and technical notes.</p><span>Open documentation <ExternalLink size={14}/></span></a>
            <a className="rs-help-card" href="https://github.com/theemeraldesign/reposcope/issues" target="_blank" rel="noreferrer"><Github/><h3>Report a problem</h3><p>Share a bug report or request a feature through GitHub Issues.</p><span>Open issue tracker <ExternalLink size={14}/></span></a>
            <a className="rs-help-card" href="mailto:support@getreposcope.cc.cd"><CircleHelp/><h3>Contact support</h3><p>Send the team a message about account access or product issues.</p><span>support@getreposcope.cc.cd <ArrowRight size={14}/></span></a>
          </div>
          <div className="rs-panel rs-faq"><h2>Frequently asked questions</h2><details><summary>How does repository analysis work?</summary><p>RepoScope reads repository metadata, sampled commit history, issues, pull requests, documentation and dependency signals through the GitHub App. It produces a weighted score and evidence-based findings.</p></details><details><summary>Does RepoScope change my code?</summary><p>No. The analysis workflow reads repository data. It does not push commits or modify files.</p></details><details><summary>Where are my reports stored?</summary><p>Reports are stored in your private RepoScope workspace. The export action downloads a JSON copy to your device.</p></details><details><summary>Why is an analysis still queued?</summary><p>Queued analyses wait for the background processing worker. Refresh Activity to see the latest status. Failed runs show an error code for troubleshooting.</p></details></div>
        </section>}
        <footer className="rs-footer"><span>© {new Date().getFullYear()} RepoScope</span><div><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/security">Security</a><a href="/cookies">Cookies</a><a href="mailto:support@getreposcope.cc.cd">Support</a></div></footer>
      </div>
    </main>
  </div>;
}

function NavItem({ active, icon, label, count, onClick }: { active: boolean; icon: React.ReactNode; label: string; count?: number; onClick: () => void }) {
  return <button type="button" className={active ? 'rs-nav-item active' : 'rs-nav-item'} onClick={onClick}>{icon}<span>{label}</span>{count !== undefined && <small>{count}</small>}</button>;
}
function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="rs-page-heading"><div><span>{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
function Status({ status }: { status: string }) {
  const label = status === 'connected' ? 'Connected' : status;
  return <span className={'rs-status ' + status.toLowerCase()}><i/>{label}</span>;
}
function Empty({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return <div className="rs-empty"><span>{icon}</span><h3>{title}</h3><p>{text}</p>{action}</div>;
}
function RepoCard({ repo, run, history, snapshot, onAnalyse, onReport, busy }: { repo: Repo; run?: Run; history: Run[]; snapshot?: any; onAnalyse: () => void; onReport: () => void; busy: boolean }) {
  return <article className="rs-repo-card"><div className="rs-repo-card-top"><span className="rs-repo-symbol"><Github size={19}/></span><span className={repo.visibility === 'private' ? 'rs-visibility private' : 'rs-visibility'}>{repo.visibility === 'private' ? <LockKeyhole size={12}/> : <Github size={12}/>} {repo.visibility}</span></div><h3><a href={`https://github.com/${repo.full_name}`} target="_blank" rel="noreferrer" className="rs-repo-title-link">{repo.full_name} <ExternalLink size={13}/></a></h3><p>{repo.description || 'No repository description provided.'}</p><div className="rs-repo-stats"><span><Star size={14}/> {snapshot?.stars_count ?? '—'} stars</span><span><GitBranch size={14}/> {snapshot?.forks_count ?? '—'} forks</span><span><Activity size={14}/> {snapshot?.open_issues_count ?? '—'} open issues</span></div><div className="rs-repo-card-bottom"><div>{run ? <><Status status={run.status}/><strong>{run.score == null ? 'Score pending' : Math.round(Number(run.score)) + '/100'}</strong></> : <span className="rs-muted">Not analysed yet</span>}</div><button className="rs-primary" onClick={onAnalyse} disabled={busy || run?.status === 'queued' || run?.status === 'running'}><Zap size={14}/>{busy ? 'Starting…' : 'Analyse'}</button></div>{run?.status === 'completed' && <button className="rs-inline-link" onClick={onReport}>Save report <ArrowRight size={14}/></button>}
    {history.length > 0 && <details className="rs-repo-history"><summary>Analysis history <span>{history.length}</span></summary><div className="rs-history-list">{history.map((item,index) => {
      const previous = history[index + 1];
      const overallDelta = previous && item.score != null && previous.score != null ? Number(item.score) - Number(previous.score) : null;
      const changes = Object.entries(item.score_breakdown || {}).map(([key,value]: [string,any]) => {
        const before = previous?.score_breakdown?.[key];
        if (!previous || value?.status === 'unavailable' || before?.status === 'unavailable' || !Number.isFinite(Number(value?.score)) || !Number.isFinite(Number(before?.score))) return null;
        return { key, score: Number(value.score), delta: Number(value.score) - Number(before.score) };
      }).filter(Boolean) as {key:string;score:number;delta:number}[];
      return <div className="rs-history-entry" key={item.id}><div className="rs-history-entry-top"><div><strong>{Math.round(Number(item.score ?? 0))}/100</strong><small>{new Date(item.completed_at || item.created_at).toLocaleString()}</small></div><span className={overallDelta == null ? 'rs-history-neutral' : overallDelta > 0 ? 'rs-history-up' : overallDelta < 0 ? 'rs-history-down' : 'rs-history-neutral'}>{overallDelta == null ? 'Baseline' : (overallDelta > 0 ? '+' : '') + Math.round(overallDelta) + ' pts'}</span></div>{changes.length > 0 && <div className="rs-history-dimensions">{changes.map(change => <span key={change.key}>{change.key.replace(/_/g,' ')} <b>{change.score}</b><i className={change.delta > 0 ? 'rs-history-up' : change.delta < 0 ? 'rs-history-down' : ''}>{change.delta > 0 ? '+' : ''}{Math.round(change.delta)}</i></span>)}</div>}</div>;
    })}</div><p className="rs-history-note">Dimension changes compare each run with the next older completed run. Unavailable evidence is excluded.</p></details>}
  </article>;
}
function TrendPanel({ runs, snapshots, repos }: { runs: Run[]; snapshots: any[]; repos: Repo[] }) {
  const scorePoints = [...runs].filter(run => run.status === 'completed' && run.score != null).sort((a,b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()).slice(-12);
  const scoreValues = scorePoints.map(run => Number(run.score));
  const firstScore = scoreValues[0], lastScore = scoreValues[scoreValues.length - 1];
  const scoreDelta = scoreValues.length > 1 ? lastScore - firstScore : null;
  const byRepo: Record<string, any[]> = {};
  for (const snapshot of snapshots) (byRepo[snapshot.repository_id] ||= []).push(snapshot);
  const trends = repos.map(repo => {
    const points = (byRepo[repo.id] || []).sort((a,b) => new Date(a.captured_at).getTime() - new Date(b.captured_at).getTime());
    return { repo, points, first: points[0], latest: points[points.length - 1] };
  }).filter(item => item.points.length > 1).sort((a,b) => new Date(b.latest.captured_at).getTime() - new Date(a.latest.captured_at).getTime()).slice(0,4);
  const sparkline = (values: number[]) => {
    if (values.length < 2) return '';
    const min = Math.min(...values), max = Math.max(...values), range = max - min || 1;
    return values.map((value,index) => ((index/(values.length-1))*100) + ',' + (34-((value-min)/range)*28)).join(' ');
  };
  const delta = (latest: number, first: number) => { const value = latest - first; return (value > 0 ? '+' : '') + value.toLocaleString(); };
  return <section className="rs-trend-section">
    <div className="rs-panel rs-score-trend"><div className="rs-panel-title"><div><span>HISTORICAL PERFORMANCE</span><h2>Workspace score trend</h2></div><small>Last {scorePoints.length} completed analyses</small></div>
      {scorePoints.length > 1 ? <div className="rs-trend-chart"><div><strong>{Math.round(lastScore)}/100</strong><span className={scoreDelta === null ? '' : scoreDelta >= 0 ? 'positive' : 'negative'}>{scoreDelta === null ? 'No change' : (scoreDelta > 0 ? '+' : '') + Math.round(scoreDelta) + ' pts'} since first point</span></div><svg viewBox="0 0 100 38" preserveAspectRatio="none" role="img" aria-label="Workspace score history"><polyline points={sparkline(scoreValues)} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/></svg><div className="rs-trend-axis"><span>{new Date(scorePoints[0].created_at).toLocaleDateString()}</span><span>{new Date(scorePoints[scorePoints.length-1].created_at).toLocaleDateString()}</span></div></div> : <p className="rs-trend-empty">Complete at least two analyses to see how repository scores change over time.</p>}
    </div>
    <div className="rs-panel rs-repo-trends"><div className="rs-panel-title"><div><span>REPOSITORY MOMENTUM</span><h2>Project health trends</h2></div></div>
      {trends.length ? trends.map(({repo,points,first,latest}) => <div className="rs-repo-trend-row" key={repo.id}><div className="rs-repo-trend-name"><strong>{repo.full_name}</strong><small>{points.length} recorded snapshots</small></div><div className="rs-repo-trend-stats"><span>Stars <b>{delta(latest.stars_count,first.stars_count)}</b></span><span>Forks <b>{delta(latest.forks_count,first.forks_count)}</b></span><span>Open issues <b>{delta(latest.open_issues_count,first.open_issues_count)}</b></span></div></div>) : <p className="rs-trend-empty">Repository trends appear after RepoScope records more than one snapshot for a project.</p>}
    </div>
  </section>;
}
function Overview({ repos, runs, snapshots, stars, averageScore, latestCompletedRuns, latestByRepo, repoById, navigate, connectGithub, githubBusy, runAnalysis, busy }: any) {
  const completed = runs.filter((r: Run) => r.status === 'completed').length;
  const queued = runs.filter((r: Run) => r.status === 'queued' || r.status === 'running').length;
  const recent = runs.slice(0,5);
  const currentFindings = (latestCompletedRuns as Run[]).flatMap((run: Run) => run.findings || []);
  const severityCounts = currentFindings.reduce((counts: Record<string, number>, finding: any) => {
    const severity = String(finding.severity || 'info').toLowerCase();
    const bucket = severity === 'high' || severity === 'critical' ? 'high' : severity === 'warning' || severity === 'medium' ? 'warning' : 'info';
    counts[bucket] = (counts[bucket] || 0) + 1;
    return counts;
  }, { high: 0, warning: 0, info: 0 });
  const findings = currentFindings.length;
  return <section className="rs-page">
    <div className="rs-overview-hero"><div><span className="rs-eyebrow">REPOSITORY INTELLIGENCE</span><h1>Your engineering workspace,<br/><em>at a glance.</em></h1><p>Track project health, spot maintenance risks and turn repository signals into your next best action.</p><div className="rs-hero-actions"><button className="rs-primary" onClick={connectGithub} disabled={githubBusy}><Plus size={16}/>{githubBusy ? 'Opening GitHub…' : 'Connect GitHub'}</button><button className="rs-ghost" onClick={() => navigate('repositories')}>Explore repositories <ArrowRight size={15}/></button></div></div><div className="rs-hero-art"><div className="rs-orbit orbit-a"/><div className="rs-orbit orbit-b"/><div className="rs-art-card"><span>WORKSPACE HEALTH</span><strong>{averageScore === null ? 'Awaiting analysis' : averageScore + '/100'}</strong><small>{averageScore === null ? 'Run your first analysis to establish a baseline.' : 'Average of each repository’s latest completed score.'}</small><div className="rs-art-bars"><i/><i/><i/><i/><i/></div></div><Sparkles className="rs-art-spark"/></div></div>
    <div className="rs-metric-grid"><Metric icon={<GitBranch/>} label="Repositories" value={repos.length} note="Connected projects"/><Metric icon={<Activity/>} label="Analyses completed" value={completed} note={queued ? queued + ' in progress' : 'Analysis history'}/><Metric icon={<Star/>} label="Stars tracked" value={stars.toLocaleString()} note="Across latest snapshots"/><Metric icon={<ShieldCheck/>} label="Current findings" value={findings} note="Latest completed analysis per repository"/></div>
    <section className="rs-panel rs-severity-panel">
      <div className="rs-panel-title"><div><span>FINDINGS PRIORITY</span><h2>What needs attention</h2></div><small>Latest completed analysis per repository</small></div>
      <div className="rs-severity-grid">
        <div className="rs-severity-item severity-high"><span>High priority</span><strong>{severityCounts.high}</strong><small>Address these first</small></div>
        <div className="rs-severity-item severity-warning"><span>Warnings</span><strong>{severityCounts.warning}</strong><small>Review recommended</small></div>
        <div className="rs-severity-item severity-info"><span>Informational</span><strong>{severityCounts.info}</strong><small>Useful context and gaps</small></div>
      </div>
      {!findings && <p className="rs-trend-empty">{latestCompletedRuns.length ? 'No findings were recorded in the latest completed analyses.' : 'Complete a repository analysis to see prioritised findings here.'}</p>}
    </section>
    <TrendPanel runs={runs} snapshots={snapshots} repos={repos} />
    <div className="rs-overview-columns"><section className="rs-panel"><div className="rs-panel-title"><div><span>YOUR PROJECTS</span><h2>Recently connected</h2></div><button className="rs-inline-link" onClick={() => navigate('repositories')}>All repositories <ArrowRight size={14}/></button></div>{repos.length ? repos.slice(0,5).map((repo: Repo) => <div className="rs-mini-repo" key={repo.id}><span className="rs-repo-symbol"><Github size={17}/></span><div><strong>{repo.full_name}</strong><small>{repo.visibility} · {repo.default_branch || 'default branch'}</small></div><Status status={latestByRepo[repo.id]?.status || 'not analysed'}/><button className="rs-icon-button" onClick={() => runAnalysis(repo.id)} title="Run analysis" disabled={busy}><Zap size={15}/></button></div>) : <Empty icon={<GitBranch/>} title="Connect your first repository" text="Install the RepoScope GitHub App to start tracking your codebase." action={<button className="rs-primary" onClick={connectGithub}>Connect GitHub</button>}/>}</section>
    <section className="rs-panel"><div className="rs-panel-title"><div><span>RECENT WORK</span><h2>Latest activity</h2></div><button className="rs-inline-link" onClick={() => navigate('activity')}>View activity <ArrowRight size={14}/></button></div>{recent.length ? recent.map((run: Run) => <div className="rs-mini-run" key={run.id}><span className="rs-run-icon"><Activity size={16}/></span><div><strong>{repoById[run.repository_id]?.full_name ?? 'Repository analysis'}</strong><small>{new Date(run.created_at).toLocaleString()}</small></div><Status status={run.status}/></div>) : <Empty icon={<Clock3/>} title="No analysis activity yet" text="Start an analysis to see project health and findings here."/>}</section></div>
    <section className="rs-bottom-callout"><div><span>TURN SIGNALS INTO ACTION</span><h2>Keep your projects moving forward.</h2><p>Review the latest findings and save reports you want to revisit.</p></div><button className="rs-secondary" onClick={() => navigate('reports')}>Open reports <ArrowRight size={15}/></button></section>
  </section>;
}
function Metric({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: number | string; note: string }) {
  return <article className="rs-metric"><span className="rs-metric-icon">{icon}</span><span className="rs-metric-label">{label}</span><strong>{value}</strong><small>{note}</small></article>;
}
