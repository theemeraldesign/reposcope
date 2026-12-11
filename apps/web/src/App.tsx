import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, ArrowRight, Bell, BookOpen, ChevronRight, CircleHelp, GitBranch, Github, LayoutDashboard, LockKeyhole, Plus, Search, Settings2, ShieldCheck, Sparkles, Star, Menu, X, CheckCircle2, Code2, GitPullRequest, Shield, Zap } from 'lucide-react';
import { createClient, type Session } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

type Repo = { id: string; full_name: string; description: string | null; visibility: 'public' | 'private'; stars_count?: number; forks_count?: number; updated_at: string };

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authError, setAuthError] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [analysisByRepo, setAnalysisByRepo] = useState<Record<string, { status: string; score: number | null }>>({});
  const [analysisBusy, setAnalysisBusy] = useState<string | null>(null);
  const [analysisNotice, setAnalysisNotice] = useState('');
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [githubBusy, setGithubBusy] = useState(false);
  const [githubError, setGithubError] = useState('');
  const [githubConnected, setGithubConnected] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('github') === 'connected') {
      setGithubConnected(true);
      url.searchParams.delete('github');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session?.user) { setRepos([]); return; }
    supabase.from('repositories').select('id,full_name,description,visibility,updated_at').order('updated_at', { ascending: false })
      .then(({ data }) => setRepos((data ?? []) as Repo[]));
  }, [session]);

  useEffect(() => {
    if (!supabase || !session?.user) { setAnalysisByRepo({}); return; }
    const refreshAnalysis = () => {
      supabase.from('analysis_runs').select('repository_id,status,score,created_at').order('created_at', { ascending: false }).limit(100)
        .then(({ data }) => {
          const latest: Record<string, { status: string; score: number | null }> = {};
          for (const run of data ?? []) if (!latest[run.repository_id]) latest[run.repository_id] = { status: run.status, score: run.score === null ? null : Number(run.score) };
          setAnalysisByRepo(latest);
        });
    };
    refreshAnalysis();
    const interval = window.setInterval(refreshAnalysis, 8000);
    return () => window.clearInterval(interval);
  }, [session, repos]);

  const filteredRepos = useMemo(() => repos.filter((repo) => repo.full_name.toLowerCase().includes(query.toLowerCase())), [repos, query]);

  async function signInWithGoogle() {
    if (!supabase) return;
    setAuthError('');
    setGoogleBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setAuthError(error.message);
      setGoogleBusy(false);
    }
  }

  async function authenticate(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setAuthError('');
    const result = authMode === 'signin'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    if (result.error) setAuthError(result.error.message);
    else if (authMode === 'signup' && !result.data.session) setAuthError('Check your email to confirm your account, then sign in.');
  }

  async function runAnalysis(repositoryId: string) {
    if (!session) return;
    setAnalysisBusy(repositoryId);
    setAnalysisNotice('');
    try {
      const response = await fetch(`https://reposcope-api.reposcope.workers.dev/v1/repositories/${repositoryId}/analyze`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not start repository analysis.');
      setAnalysisByRepo((current) => ({ ...current, [repositoryId]: { status: 'queued', score: null } }));
      setAnalysisNotice('Analysis queued. RepoScope is collecting repository evidence.');
    } catch (error) {
      setAnalysisNotice(error instanceof Error ? error.message : 'Analysis request failed.');
    } finally {
      setAnalysisBusy(null);
    }
  }

  async function connectGithub() {
    if (!supabase || !session) return;
    setGithubBusy(true);
    setGithubError('');
    try {
      const response = await fetch('https://reposcope-api.reposcope.workers.dev/auth/github/install', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const result = await response.json();
      if (!response.ok || !result.installationUrl) {
        throw new Error(result.error || 'Could not start GitHub installation.');
      }
      window.location.assign(result.installationUrl);
    } catch (error) {
      setGithubError(error instanceof Error ? error.message : 'GitHub connection failed.');
      setGithubBusy(false);
    }
  }

  if (!supabase) return <SetupScreen />;
  if (loading) return <div className="loading-screen"><span className="brand-mark">R</span><p>Preparing your workspace…</p></div>;
  if (!session && window.location.pathname !== '/login') return <LandingPage />;
  if (!session) return <AuthScreen email={email} password={password} setEmail={setEmail} setPassword={setPassword} mode={authMode} setMode={setAuthMode} error={authError} onSubmit={authenticate} googleBusy={googleBusy} onGoogleSignIn={signInWithGoogle} />;

  const initials = (session.user.email ?? 'U').slice(0, 1).toUpperCase();
  return <div className="app-shell">
    <aside className={mobileOpen ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><span className="brand-mark">R</span><span>reposcope</span><button className="icon-button mobile-close" onClick={() => setMobileOpen(false)}><X size={18}/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>
        <a className="nav-item active"><LayoutDashboard size={17}/> Overview</a>
        <a className="nav-item"><GitBranch size={17}/> Repositories <span className="nav-count">{repos.length}</span></a>
        <a className="nav-item"><Activity size={17}/> Activity</a>
        <a className="nav-item"><BookOpen size={17}/> Reports</a>
      </nav>
      <div className="sidebar-bottom">
        <a className="nav-item"><Settings2 size={17}/> Settings</a>
        <a className="nav-item"><CircleHelp size={17}/> Help centre</a>
        <div className="profile-chip"><span className="avatar">{initials}</span><span className="profile-email">{session.user.email}</span><button className="icon-button" title="Sign out" onClick={() => supabase.auth.signOut()}><ArrowUpRight size={16}/></button></div>
      </div>
    </aside>
    {mobileOpen && <button className="scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
    <main className="main-area">
      <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)}><Menu size={19}/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/> Overview</div><div className="top-actions"><span className="status-dot"/> All systems operational <button className="icon-button"><Bell size={18}/></button></div></header>
      <div className="content">
        <section className="welcome-row"><div><div className="eyebrow">REPOSITORY INTELLIGENCE</div><h1>Your codebase, in focus.</h1><p className="subheading">A clear picture of what is happening across your repositories.</p></div><button className="primary-button" onClick={connectGithub} disabled={githubBusy}><Plus size={17}/> {githubBusy ? "Opening GitHub…" : "Connect GitHub"}</button></section>
        {githubConnected && <div className="github-success" role="status"><CheckCircle2 size={17}/> GitHub installation connected. Syncing your repositories…</div>}
        {githubError && <div className="auth-error" role="alert">{githubError}</div>}
        {analysisNotice && <div className="auth-error" role="status">{analysisNotice}</div>}
        <section className="metric-grid">
          <Metric icon={<GitBranch size={18}/>} label="Repositories" value={String(repos.length)} note="Connected to your workspace"/>
          <Metric icon={<Activity size={18}/>} label="Analyses completed" value="—" note="No analysis runs yet"/>
          <Metric icon={<Star size={18}/>} label="Stars tracked" value="—" note="Waiting for repository data"/>
          <Metric icon={<ShieldCheck size={18}/>} label="Health overview" value="Pending" note="Your first analysis is next"/>
        </section>
        <section className="panel repo-panel"><div className="panel-heading"><div><h2>Your repositories</h2><p>Monitor public and private projects in one place.</p></div><div className="repo-tools"><div className="search-field"><Search size={16}/><input placeholder="Find a repository" value={query} onChange={(e) => setQuery(e.target.value)}/></div><button className="secondary-button" onClick={connectGithub} disabled={githubBusy}><Plus size={15}/> Add repository</button></div></div>
          {filteredRepos.length ? <div className="repo-list">{filteredRepos.map((repo) => <article className="repo-row" key={repo.id}><div className="repo-icon"><Github size={18}/></div><div className="repo-info"><strong>{repo.full_name}</strong><p>{repo.description || 'No description provided.'}</p></div><span className={repo.visibility === 'private' ? 'visibility private' : 'visibility'}>{repo.visibility === 'private' ? <LockKeyhole size={12}/> : <Github size={12}/>} {repo.visibility}</span><span className="repo-date">{new Date(repo.updated_at).toLocaleDateString()}</span><div className="repo-analysis">
            {analysisByRepo[repo.id] && <span className="analysis-status">{analysisByRepo[repo.id].status === 'completed' && analysisByRepo[repo.id].score !== null ? `Score ${Math.round(analysisByRepo[repo.id].score!)}/100` : analysisByRepo[repo.id].status}</span>}
            <button className="secondary-button" onClick={() => runAnalysis(repo.id)} disabled={analysisBusy === repo.id}>{analysisBusy === repo.id ? 'Analysing…' : 'Analyse'}</button>
          </div><ChevronRight size={17} className="muted-icon"/></article>)}</div> : <div className="empty-state"><div className="empty-icon"><GitBranch size={22}/></div><h3>{query ? 'No matching repositories' : 'Your workspace is ready'}</h3><p>{query ? 'Try a different repository name.' : 'Connect GitHub to bring your repositories into RepoScope. Your first health report will appear here.'}</p>{!query && <button className="primary-button" onClick={connectGithub} disabled={githubBusy}><Github size={16}/> {githubBusy ? "Opening GitHub…" : "Connect GitHub"}</button>}</div>}
        </section>
        <div className="footer-note"><Sparkles size={14}/> Insights are based on repository evidence, with data freshness shown in every report.</div>
      </div>
    </main>
  </div>;
}

function LandingPage() {
  return <div className="landing-page">
    <header className="landing-nav">
      <a className="landing-brand" href="/"><span className="brand-mark">R</span><span>reposcope</span></a>
      <nav><a href="#features">Features</a><a href="#workflow">How it works</a><a href="#security">Security</a></nav>
      <div className="landing-nav-actions"><a className="landing-signin" href="/login">Sign in</a><a className="landing-cta" href="/login">Get started <ArrowUpRight size={15}/></a></div>
    </header>
    <main>
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-kicker"><span/> REPOSITORY INTELLIGENCE FOR BUILDERS</div>
          <h1>Know your codebase.<br/><em>Build with confidence.</em></h1>
          <p>RepoScope turns GitHub activity and repository signals into a clearer view of project health, maintenance risks and engineering progress.</p>
          <div className="landing-hero-actions"><a className="landing-cta large" href="/login">Connect your GitHub <ArrowRight size={17}/></a><a className="landing-text-link" href="#features">Explore the platform <ChevronRight size={15}/></a></div>
          <div className="landing-proof"><span><CheckCircle2 size={15}/> Read-only repository access</span><span><CheckCircle2 size={15}/> Private by default</span></div>
        </div>
        <div className="landing-product-card">
          <div className="preview-top"><div><span className="preview-dot"/> REPOSITORY OVERVIEW</div><span className="preview-live">LIVE PREVIEW</span></div>
          <div className="preview-repo"><div className="preview-github"><Github size={20}/></div><div><strong>your-project</strong><small>main · Updated recently</small></div><span className="preview-branch">Private</span></div>
          <div className="preview-score"><div><small>PROJECT HEALTH</small><strong>In focus</strong><span>Understand the signals behind your code.</span></div><div className="preview-ring"><span>R</span></div></div>
          <div className="preview-stats"><div><small>ACTIVITY</small><strong><Activity size={14}/> Tracked</strong></div><div><small>MAINTENANCE</small><strong><ShieldCheck size={14}/> Reviewed</strong></div><div><small>INSIGHTS</small><strong><Zap size={14}/> Evidence-led</strong></div></div>
          <div className="preview-note"><Sparkles size={14}/> A clearer picture of what needs attention.</div>
        </div>
        <div className="landing-orb orb-one"/><div className="landing-orb orb-two"/>
      </section>
      <section className="landing-strip"><span>BUILT FOR DEVELOPERS WHO CARE ABOUT</span><strong>Code quality</strong><i/><strong>Project momentum</strong><i/><strong>Engineering visibility</strong></section>
      <section className="landing-section" id="features">
        <div className="landing-section-heading"><div className="landing-kicker">A BETTER VIEW OF YOUR WORK</div><h2>From repository activity<br/>to useful engineering insight.</h2><p>Keep the important signals in one workspace. Understand what is happening, then decide what to do next.</p></div>
        <div className="landing-feature-grid">
          <article><span className="feature-icon"><Activity size={20}/></span><h3>Repository health</h3><p>Review repository signals and health assessments with clear evidence behind each result.</p></article>
          <article><span className="feature-icon"><GitPullRequest size={20}/></span><h3>Development activity</h3><p>Bring commits, issues and pull request activity into a single project view.</p></article>
          <article><span className="feature-icon"><ShieldCheck size={20}/></span><h3>Maintenance signals</h3><p>Spot maintenance concerns and dependency risks before they become harder to manage.</p></article>
          <article><span className="feature-icon"><Code2 size={20}/></span><h3>Understandable reports</h3><p>Turn technical evidence into findings and practical next steps for your project.</p></article>
        </div>
        <p className="landing-disclaimer">RepoScope is actively being developed. Feature availability depends on the current release and connected repository data.</p>
      </section>
      <section className="landing-workflow" id="workflow"><div><div className="landing-kicker">A SIMPLE WORKFLOW</div><h2>Your repositories.<br/>One clear workspace.</h2><p>Start with your GitHub account. Choose the repositories you want RepoScope to inspect. Review the data and analysis as it becomes available.</p><a className="landing-cta" href="/login">Start with GitHub <ArrowRight size={16}/></a></div><div className="workflow-steps"><div><span>01</span><section><strong>Connect GitHub</strong><p>Install the RepoScope GitHub App and grant access to selected repositories.</p></section></div><div><span>02</span><section><strong>Sync your projects</strong><p>RepoScope brings authorised repository details into your private workspace.</p></section></div><div><span>03</span><section><strong>Review insights</strong><p>Run an analysis and review findings, scores and recommendations.</p></section></div></div></section>
      <section className="landing-security" id="security"><div className="security-icon"><Shield size={25}/></div><div><div className="landing-kicker">YOUR CODE STAYS YOURS</div><h2>Privacy and control come first.</h2><p>RepoScope uses a GitHub App with read-only repository permissions. Private repository data is scoped to your account and is not made public by default.</p></div><a href="https://github.com/theemeraldesign/reposcope/blob/main/docs/SECURITY.md" target="_blank" rel="noreferrer">Read security notes <ArrowUpRight size={15}/></a></section>
      <section className="landing-final"><div className="landing-kicker">MAKE YOUR NEXT DECISION WITH CONTEXT</div><h2>See the bigger picture<br/>behind your repositories.</h2><a className="landing-cta large" href="/login">Get started with RepoScope <ArrowRight size={17}/></a></section>
    </main>
    <footer className="landing-footer"><a className="landing-brand" href="/"><span className="brand-mark">R</span><span>reposcope</span></a><span>Repository intelligence for thoughtful engineering.</span><div><a href="https://github.com/theemeraldesign/reposcope" target="_blank" rel="noreferrer">GitHub</a><a href="https://github.com/theemeraldesign/reposcope/issues" target="_blank" rel="noreferrer">Support & issues</a><a href="https://github.com/theemeraldesign/reposcope/blob/main/README.md" target="_blank" rel="noreferrer">Documentation</a></div><small>© {new Date().getFullYear()} RepoScope. Built by Emerald Designs.</small></footer>
  </div>;
}

function Metric({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note: string }) {
  return <div className="metric-card"><div className="metric-top"><span className="metric-icon">{icon}</span><span>{label}</span></div><strong>{value}</strong><p>{note}</p></div>;
}
function SetupScreen() {
  return <div className="auth-page"><div className="auth-card"><span className="brand-mark">R</span><h1>Configure RepoScope</h1><p>Add the Supabase project URL and publishable key to the web app environment before starting the frontend.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div></div>;
}
function AuthScreen(props: { email: string; password: string; setEmail: (v: string) => void; setPassword: (v: string) => void; mode: 'signin' | 'signup'; setMode: (v: 'signin' | 'signup') => void; error: string; onSubmit: (e: React.FormEvent) => void; googleBusy: boolean; onGoogleSignIn: () => void }) {
  return <div className="auth-page"><div className="auth-card"><div className="brand auth-brand"><span className="brand-mark">R</span><span>reposcope</span></div><div className="eyebrow">YOUR ENGINEERING WORKSPACE</div><h1>{props.mode === 'signin' ? 'Welcome back.' : 'Create your account.'}</h1><p>Sign in to understand the health and momentum of your repositories.</p><form onSubmit={props.onSubmit}><label>Email address<input type="email" required autoComplete="email" value={props.email} onChange={(e) => props.setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" minLength={8} required autoComplete={props.mode === 'signin' ? 'current-password' : 'new-password'} value={props.password} onChange={(e) => props.setPassword(e.target.value)} placeholder="At least 8 characters"/></label>{props.error && <div className="auth-error">{props.error}</div>}<button className="primary-button full-button" type="submit">{props.mode === 'signin' ? 'Sign in' : 'Create account'} <ArrowUpRight size={16}/></button></form><div className="auth-divider"><span>OR CONTINUE WITH</span></div><button className="google-button" type="button" onClick={props.onGoogleSignIn} disabled={props.googleBusy}><span className="google-g">G</span>{props.googleBusy ? "Connecting to Google…" : "Continue with Google"}</button><div className="auth-switch">{props.mode === 'signin' ? 'New to RepoScope?' : 'Already have an account?'} <button onClick={() => props.setMode(props.mode === 'signin' ? 'signup' : 'signin')}>{props.mode === 'signin' ? 'Create an account' : 'Sign in'}</button></div><div className="secure-note"><LockKeyhole size={13}/> Your repositories stay private by default.</div></div></div>;
}

export default App;
