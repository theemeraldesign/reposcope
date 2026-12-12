import { useEffect, useState } from 'react';
import { Activity, ArrowUpRight, ArrowRight, ChevronRight, Github, LockKeyhole, ShieldCheck, Sparkles, CheckCircle2, Code2, GitPullRequest, Shield, Zap } from 'lucide-react';
import { createClient, type Session } from '@supabase/supabase-js';
import Dashboard from './Dashboard';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

type Repo = { id: string; full_name: string; description: string | null; visibility: 'public' | 'private'; stars_count?: number; forks_count?: number; updated_at: string };

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(['/signup', '/sign'].includes(window.location.pathname) ? 'signup' : 'signin');
  const [authError, setAuthError] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [analysisNotice, setAnalysisNotice] = useState('');
  const [githubBusy, setGithubBusy] = useState(false);
  const [githubError, setGithubError] = useState('');
  const [githubConnected, setGithubConnected] = useState(false);

  useEffect(() => {
    const path = window.location.pathname.replace(/\\/$/, '') || '/';
    const pageMeta: Record<string, { title: string; description: string }> = {
      '/': {
        title: 'RepoScope | GitHub Repository Health & Engineering Insights',
        description: 'Understand GitHub repository health, engineering activity, maintenance risks and project progress with evidence-led insights from RepoScope.',
      },
      '/privacy': { title: 'Privacy Policy | RepoScope', description: 'Read how RepoScope handles account information, GitHub repository data, reports, storage and privacy requests.' },
      '/terms': { title: 'Terms of Service | RepoScope', description: 'Review the terms governing access to and use of the RepoScope repository intelligence platform.' },
      '/security': { title: 'Security Practices | RepoScope', description: 'Learn how RepoScope approaches GitHub permissions, credential handling, data isolation and vulnerability reports.' },
      '/cookies': { title: 'Cookie Policy | RepoScope', description: 'Learn about essential browser storage and session cookies used by RepoScope.' },
    };
    const page = pageMeta[path];
    const privateRoute = Boolean(session) || ['/login', '/signup', '/sign'].includes(path) || path.startsWith('/shared/') || !page;
    const setMeta = (selector: string, attribute: string, value: string) => {
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      if (!element) {
        element = document.createElement('meta');
        const [key, expected] = selector.match(/\\[(name|property)="([^"]+)"\\]/)?.slice(1) ?? [];
        if (key && expected) element.setAttribute(key, expected);
        document.head.appendChild(element);
      }
      element.setAttribute(attribute, value);
    };
    if (page) {
      document.title = page.title;
      setMeta('meta[name="description"]', 'content', page.description);
      setMeta('meta[property="og:title"]', 'content', page.title);
      setMeta('meta[property="og:description"]', 'content', page.description);
    }
    setMeta('meta[name="robots"]', 'content', privateRoute ? 'noindex, nofollow, noarchive' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
    setMeta('meta[name="googlebot"]', 'content', privateRoute ? 'noindex, nofollow, noarchive' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `https://getreposcope.cc.cd${page ? path === '/' ? '/' : path : '/'}`;
  }, [session]);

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
    supabase.from('repositories').select('id,full_name,description,visibility,updated_at,default_branch,is_archived,last_synced_at').order('updated_at', { ascending: false })
      .then(({ data }) => setRepos((data ?? []) as Repo[]));
  }, [session]);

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
    if (authMode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
      return;
    }
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/signup` } });
    if (error) { setAuthError(error.message); return; }
    if (data.session) { window.history.replaceState({}, '', '/'); return; }
    setOtpSent(true);
    setOtp('');
  }

  async function verifySignupCode(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setAuthError('');
    const { error } = await supabase.auth.verifyOtp({ email, token: otp.trim(), type: 'signup' });
    if (error) setAuthError(error.message);
    else window.history.replaceState({}, '', '/');
  }

  async function resendSignupCode() {
    if (!supabase) return;
    setAuthError('');
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) setAuthError(error.message);
    else setAuthError('A new verification code has been sent.');
  }

  async function runAnalysis(repositoryId: string) {
    if (!session) return;
    setAnalysisNotice('');
    try {
      const response = await fetch(`https://reposcope-api.reposcope.workers.dev/v1/repositories/${repositoryId}/analyze`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not start repository analysis.');
      setAnalysisNotice('Analysis queued. RepoScope is collecting repository evidence.');
    } catch (error) {
      setAnalysisNotice(error instanceof Error ? error.message : 'Analysis request failed.');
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

  const sharedMatch = window.location.pathname.match(/^\/shared\/([A-Za-z0-9_-]+)$/);
  if (sharedMatch) return <SharedReportPage token={sharedMatch[1]} />;

  if (!supabase) return <SetupScreen />;
  if (loading) return <div className="loading-screen"><span className="brand-mark">R</span><p>Preparing your workspace…</p></div>;
  if (['/privacy', '/terms', '/security', '/cookies'].includes(window.location.pathname)) return <LegalPage />;
  if (window.location.pathname === '/sign') window.history.replaceState({}, '', '/signup');
  if (!session && !['/login', '/signup'].includes(window.location.pathname)) return <LandingPage />;
  if (!session) return <AuthScreen email={email} password={password} setEmail={setEmail} setPassword={setPassword} otp={otp} setOtp={setOtp} otpSent={otpSent} mode={['/signup', '/sign'].includes(window.location.pathname) ? 'signup' : 'signin'} setMode={(mode) => { setAuthMode(mode); setOtpSent(false); setAuthError(''); window.history.pushState({}, '', mode === 'signup' ? '/signup' : '/login'); }} error={authError} onSubmit={authenticate} onVerify={verifySignupCode} onResend={resendSignupCode} googleBusy={googleBusy} onGoogleSignIn={signInWithGoogle} />

  return <Dashboard
    supabase={supabase}
    session={session}
    repos={repos}
    runAnalysis={runAnalysis}
    connectGithub={connectGithub}
    githubBusy={githubBusy}
    githubConnected={githubConnected}
    githubError={githubError}
    analysisNotice={analysisNotice}
  />;
}


type SharedReport = { title: string; report_data: Record<string, unknown>; created_at: string };

function SharedReportPage({ token }: { token: string }) {
  const [report, setReport] = useState<SharedReport | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    fetch(`https://reposcope-api.reposcope.workers.dev/v1/shared-reports/${encodeURIComponent(token)}`)
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error === 'SHARED_REPORT_NOT_FOUND' ? 'This report link is invalid or has been revoked.' : 'Could not load this report.');
        if (active) setReport(result.report);
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load this report.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);
  if (loading) return <div className="loading-screen"><span className="brand-mark">R</span><p>Loading shared report…</p></div>;
  if (error || !report) return <main className="loading-screen"><h1>Report unavailable</h1><p>{error || 'This report link is no longer available.'}</p><a href="/">Go to RepoScope</a></main>;
  const data = report.report_data || {};
  const dimensions = Object.entries((data.score_breakdown || {}) as Record<string, { score?: number | null; status?: string; evidence?: Record<string, unknown> }>);
  const findings = Array.isArray(data.findings) ? data.findings as Array<{ severity?: string; title?: string; detail?: string }> : [];
  return <main style={{minHeight:'100vh',background:'#f4f8f5',padding:'36px 18px',color:'#18342a'}}>
    <article style={{maxWidth:920,margin:'0 auto',background:'#fff',border:'1px solid #e1eae4',borderRadius:20,padding:'clamp(22px,5vw,48px)',boxShadow:'0 16px 48px rgba(20,60,40,.06)'}}>
      <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,borderBottom:'1px solid #e7eee9',paddingBottom:20}}>
        <a href="/" style={{fontWeight:800,color:'#16734e',textDecoration:'none'}}>RepoScope</a><span style={{fontSize:12,color:'#718078'}}>SHARED REPORT · READ ONLY</span>
      </header>
      <p style={{fontSize:12,letterSpacing:'.12em',fontWeight:700,color:'#438365',marginTop:32}}>REPOSITORY HEALTH REPORT</p>
      <h1 style={{fontSize:'clamp(26px,5vw,38px)',lineHeight:1.2,margin:'10px 0'}}>{report.title}</h1>
      <p style={{color:'#718078'}}>Created {new Date(report.created_at).toLocaleDateString()}</p>
      <div style={{fontSize:44,fontWeight:800,color:'#16734e',margin:'24px 0'}}>{data.score == null ? 'Score unavailable' : Math.round(Number(data.score)) + ' / 100'}</div>
      <h2>Assessment dimensions</h2>
      <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:14}}><thead><tr>{['Dimension','Score','Status','Evidence'].map(label=><th key={label} style={{textAlign:'left',padding:12,background:'#f3f7f4'}}>{label}</th>)}</tr></thead><tbody>{dimensions.map(([key,item])=><tr key={key}>{[key.replace(/_/g,' '),item?.score == null ? 'Not assessed' : item.score+'/100',item?.status || 'available',JSON.stringify(item?.evidence || {})].map((value,i)=><td key={i} style={{padding:12,borderBottom:'1px solid #e7eee9',verticalAlign:'top',overflowWrap:'anywhere'}}>{value}</td>)}</tr>)}</tbody></table></div>
      <h2 style={{marginTop:32}}>Findings and recommendations</h2>
      {findings.length ? findings.map((item,index)=><section key={index} style={{padding:'16px 0',borderBottom:'1px solid #e7eee9'}}><small style={{color:'#438365',fontWeight:800,textTransform:'uppercase'}}>{item.severity || 'info'}</small><h3 style={{margin:'6px 0'}}>{item.title}</h3><p style={{margin:0,color:'#64766c'}}>{item.detail}</p></section>) : <p>No findings recorded.</p>}
      <p style={{fontSize:12,color:'#829087',marginTop:30}}>RepoScope scores are heuristic indicators. They are not a security certification.</p>
      <a href="/" style={{display:'inline-block',marginTop:12,color:'#16734e',fontWeight:700}}>Explore RepoScope</a>
    </article>
  </main>;
}

function LandingPage() {
  return <div className="landing-page">
    <header className="landing-nav">
      <a className="landing-brand rs-brand-lockup" href="/"><img src="https://res.cloudinary.com/egxajbjx/image/upload/v1797008565/1001846715.png" alt="" /><span className="rs-wordmark">RepoScope</span></a>
      <nav><a href="#features">Features</a><a href="#workflow">How it works</a><a href="#security">Security</a></nav>
      <div className="landing-nav-actions"><a className="landing-signin" href="/login">Sign in</a><a className="landing-cta" href="/signup">Get started <ArrowUpRight size={15}/></a></div>
    </header>
    <main>
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-kicker"><span/> REPOSITORY INTELLIGENCE FOR BUILDERS</div>
          <h1>Know your codebase.<br/><em>Build with confidence.</em></h1>
          <p>RepoScope turns GitHub activity and repository signals into a clearer view of project health, maintenance risks and engineering progress.</p>
          <div className="landing-hero-actions"><a className="landing-cta large" href="/signup">Connect your GitHub <ArrowRight size={17}/></a><a className="landing-text-link" href="#features">Explore the platform <ChevronRight size={15}/></a></div>
          <div className="landing-proof"><span><CheckCircle2 size={15}/> Read-only repository access</span><span><CheckCircle2 size={15}/> Private by default</span></div>
        </div>
        <div className="landing-product-card">
          <div className="preview-top"><div><span className="preview-dot"/> REPOSITORY OVERVIEW</div><span className="preview-live">ILLUSTRATIVE SAMPLE</span></div>
          <div className="preview-repo"><div className="preview-github"><Github size={20}/></div><div><strong>sample-org / api-platform</strong><small>Example repository · main branch</small></div><span className="preview-branch">Private</span></div>
          <div className="preview-score"><div><small>PROJECT HEALTH</small><strong>In focus</strong><span>Understand the signals behind your code.</span></div><div className="preview-ring"><span>R</span></div></div>
          <div className="preview-stats"><div><small>ACTIVITY</small><strong><Activity size={14}/> Tracked</strong></div><div><small>MAINTENANCE</small><strong><ShieldCheck size={14}/> Reviewed</strong></div><div><small>INSIGHTS</small><strong><Zap size={14}/> Evidence-led</strong></div></div>
          <div className="preview-note"><Sparkles size={14}/> Example interface only. Your workspace displays your connected GitHub data.</div>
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
      <section className="landing-workflow" id="workflow"><div><div className="landing-kicker">A SIMPLE WORKFLOW</div><h2>Your repositories.<br/>One clear workspace.</h2><p>Start with your GitHub account. Choose the repositories you want RepoScope to inspect. Review the data and analysis as it becomes available.</p><a className="landing-cta" href="/signup">Start with GitHub <ArrowRight size={16}/></a></div><div className="workflow-steps"><div><span>01</span><section><strong>Connect GitHub</strong><p>Install the RepoScope GitHub App and grant access to selected repositories.</p></section></div><div><span>02</span><section><strong>Sync your projects</strong><p>RepoScope brings authorised repository details into your private workspace.</p></section></div><div><span>03</span><section><strong>Review insights</strong><p>Run an analysis and review findings, scores and recommendations.</p></section></div></div></section>
      <section className="landing-security" id="security"><div className="security-icon"><Shield size={25}/></div><div><div className="landing-kicker">YOUR CODE STAYS YOURS</div><h2>Privacy and control come first.</h2><p>RepoScope uses a GitHub App with read-only repository permissions. Private repository data is scoped to your account and is not made public by default.</p></div><a href="https://github.com/theemeraldesign/reposcope/blob/main/docs/SECURITY.md" target="_blank" rel="noreferrer">Read security notes <ArrowUpRight size={15}/></a></section>
      <section className="landing-final"><div className="landing-kicker">MAKE YOUR NEXT DECISION WITH CONTEXT</div><h2>See the bigger picture<br/>behind your repositories.</h2><a className="landing-cta large" href="/signup">Get started with RepoScope <ArrowRight size={17}/></a></section>
    </main>
    <footer className="landing-footer"><a className="landing-brand rs-brand-lockup" href="/"><img src="https://res.cloudinary.com/egxajbjx/image/upload/v1797008565/1001846715.png" alt="RepoScope" /><span className="rs-wordmark">RepoScope</span></a><span>Repository intelligence for thoughtful engineering.</span><div><a href="mailto:support@getreposcope.cc.cd">Email support</a><a href="https://github.com/theemeraldesign/reposcope" target="_blank" rel="noreferrer">GitHub</a><a href="https://github.com/theemeraldesign/reposcope/issues" target="_blank" rel="noreferrer">Support & issues</a><a href="https://github.com/theemeraldesign/reposcope/blob/main/README.md" target="_blank" rel="noreferrer">Documentation</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/security">Security</a><a href="/cookies">Cookies</a></div><small>© {new Date().getFullYear()} RepoScope. Built by Emerald Designs.</small></footer>
  </div>;
}


function LegalPage() {
  const path = window.location.pathname;
  const pages: Record<string, { title: string; intro: string; sections: { title: string; body: string }[] }> = {
    '/privacy': { title: 'Privacy policy', intro: 'This page explains how RepoScope handles account, repository and usage data. Last updated 11 December 2026.', sections: [
      { title: 'Information we process', body: 'RepoScope processes your account email and profile details, GitHub account and installation identifiers, repository metadata, sampled repository signals, analysis results and reports you create. We use this information to provide the workspace and its analysis features.' },
      { title: 'Repository access', body: 'When you install the RepoScope GitHub App, GitHub grants access according to the permissions shown during installation. RepoScope uses this access to read repository information needed for analysis. Review the permissions on GitHub before approving an installation.' },
      { title: 'Storage and security', body: 'Account and application data are stored in the connected Supabase project. Server-side integration credentials are kept in Cloudflare Worker secrets and are not shipped to the browser. No online service is risk-free, so do not connect repositories you are not authorised to share with the service.' },
      { title: 'Sharing and retention', body: 'Reports are private by default. RepoScope does not publish your repository data as a public report unless a public sharing feature is explicitly enabled. Data is retained while needed to provide your account and workspace. Contact support to request account or data deletion.' },
      { title: 'Your choices', body: 'You control which repositories you grant to the GitHub App. You can change the installation access from GitHub settings. For privacy questions or data requests, email support@getreposcope.cc.cd.' }
    ]},
    '/terms': { title: 'Terms of service', intro: 'These terms govern your use of RepoScope. Last updated 11 December 2026.', sections: [
      { title: 'Use of the service', body: 'Use RepoScope only for repositories and data you own or are authorised to access. You are responsible for your account, your GitHub permissions and activity performed through your account.' },
      { title: 'Analysis limitations', body: 'RepoScope provides automated assessments based on sampled repository evidence and heuristic scoring. Scores and findings are informational, may be incomplete and are not a substitute for professional security, legal or engineering review.' },
      { title: 'Acceptable use', body: 'Do not attempt to disrupt the service, bypass access controls, access another user’s data, or use RepoScope in violation of applicable law or third-party rights.' },
      { title: 'Availability and changes', body: 'Features may change as the product develops. We aim to keep the service reliable but do not promise uninterrupted availability. We may update these terms as the product evolves.' },
      { title: 'Contact', body: 'Questions about these terms should be sent to support@getreposcope.cc.cd.' }
    ]},
    '/security': { title: 'Security', intro: 'How RepoScope approaches repository access and application security. Last updated 11 December 2026.', sections: [
      { title: 'GitHub App permissions', body: 'RepoScope connects through a GitHub App. The installation screen shows the requested permissions and repository scope. You choose which repositories to grant and can revoke access from GitHub at any time.' },
      { title: 'Credential handling', body: 'GitHub App private keys, webhook secrets and Supabase service credentials belong in server-side Cloudflare Worker secrets. They must never be committed to source control or exposed through frontend environment variables.' },
      { title: 'Data isolation', body: 'User-owned records are protected by Supabase Row Level Security policies. Reports are private by default. The application should only expose records belonging to the authenticated account.' },
      { title: 'Report a vulnerability', body: 'Please report suspected security issues privately to support@getreposcope.cc.cd. Include reproduction steps and avoid publishing exploit details before the team has had a chance to investigate.' }
    ]},
    '/cookies': { title: 'Cookie policy', intro: 'A summary of browser storage used by RepoScope. Last updated 11 December 2026.', sections: [
      { title: 'Essential session storage', body: 'RepoScope uses Supabase authentication session storage to keep you signed in and protect authenticated requests. This storage is required for account and workspace functionality.' },
      { title: 'No advertising cookies', body: 'The current application does not use advertising cookies or third-party behavioural advertising trackers.' },
      { title: 'Managing storage', body: 'You can sign out to end your active session. Clearing site data in your browser also removes locally stored session information and requires you to sign in again.' }
    ]}
  };
  const page = pages[path] ?? pages['/privacy'];
  return <main className="rs-legal-page"><header><a href="/" className="rs-legal-brand rs-brand-lockup"><img src="https://res.cloudinary.com/egxajbjx/image/upload/v1797008565/1001846715.png" alt=""/><span className="rs-wordmark">RepoScope</span></a><a href="/login">Sign in <ArrowUpRight size={14}/></a></header><article><a href="/" className="rs-back-link">← Back to RepoScope</a><span className="rs-eyebrow">REPOSCOPE POLICIES</span><h1>{page.title}</h1><p className="rs-legal-intro">{page.intro}</p>{page.sections.map(section => <section key={section.title}><h2>{section.title}</h2><p>{section.body}</p></section>)}<div className="rs-legal-contact">Questions? <a href="mailto:support@getreposcope.cc.cd">support@getreposcope.cc.cd</a></div></article><footer>© {new Date().getFullYear()} RepoScope · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/security">Security</a> · <a href="/cookies">Cookies</a></footer></main>;
}

function SetupScreen() {
  return <div className="auth-page"><div className="auth-card"><span className="brand-mark">R</span><h1>Configure RepoScope</h1><p>Add the Supabase project URL and publishable key to the web app environment before starting the frontend.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div></div>;
}
function AuthScreen(props: { email: string; password: string; setEmail: (v: string) => void; setPassword: (v: string) => void; otp: string; setOtp: (v: string) => void; otpSent: boolean; mode: 'signin' | 'signup'; setMode: (v: 'signin' | 'signup') => void; error: string; onSubmit: (e: React.FormEvent) => void; onVerify: (e: React.FormEvent) => void; onResend: () => void; googleBusy: boolean; onGoogleSignIn: () => void }) {
  const signup = props.mode === 'signup';
  return <div className="auth-page"><div className="auth-card"><div className="brand auth-brand rs-brand-lockup"><img className="auth-logo" src="https://res.cloudinary.com/egxajbjx/image/upload/v1797008565/1001846715.png" alt=""/><span className="rs-wordmark">RepoScope</span></div><div className="eyebrow">YOUR ENGINEERING WORKSPACE</div>
    {props.otpSent ? <>
      <h1>Check your email.</h1><p>We sent a six-digit verification code to <strong>{props.email}</strong>. Enter it below to finish creating your RepoScope account.</p>
      <form onSubmit={props.onVerify}><label>Six-digit code<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={props.otp} onChange={(e) => props.setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000"/></label>
        {props.error && <div className="auth-error">{props.error}</div>}
        <button className="primary-button full-button" type="submit" disabled={props.otp.length !== 6}>Verify email <ArrowUpRight size={16}/></button>
      </form>
      <div className="auth-switch">Didn't receive it? <button type="button" onClick={props.onResend}>Resend code</button></div>
      <div className="auth-switch"><button type="button" onClick={() => props.setMode('signup')}>Back to signup</button></div>
    </> : <>
      <h1>{signup ? 'Create your account.' : 'Welcome back.'}</h1><p>{signup ? 'Create your RepoScope account with your email and password.' : 'Sign in to understand the health and momentum of your repositories.'}</p>
      <form onSubmit={props.onSubmit}><label>Email address<input type="email" required autoComplete="email" value={props.email} onChange={(e) => props.setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" minLength={8} required autoComplete={signup ? 'new-password' : 'current-password'} value={props.password} onChange={(e) => props.setPassword(e.target.value)} placeholder="At least 8 characters"/></label>{props.error && <div className="auth-error">{props.error}</div>}<button className="primary-button full-button" type="submit">{signup ? 'Create account' : 'Sign in'} <ArrowUpRight size={16}/></button></form>
      <div className="auth-divider"><span>OR CONTINUE WITH</span></div><button className="google-button" type="button" onClick={props.onGoogleSignIn} disabled={props.googleBusy}><span className="google-g">G</span>{props.googleBusy ? "Connecting to Google…" : "Continue with Google"}</button>
      <div className="auth-switch">{signup ? 'Already have an account?' : 'New to RepoScope?'} <button type="button" onClick={() => props.setMode(signup ? 'signin' : 'signup')}>{signup ? 'Sign in' : 'Create an account'}</button></div>
    </>}
    <div className="secure-note"><LockKeyhole size={13}/> Your repositories stay private by default.</div>
  </div></div>;
}

export default App;
