import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowUpRight, BookOpen, GraduationCap, LayoutGrid, LogOut, Menu, ShieldCheck, X } from 'lucide-react';

export type AppView = 'home' | 'student' | 'admin' | 'guide';
interface TopNavProps {
  onNavigate: (view: AppView) => void;
  currentView: AppView;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}
export function TopNav({ onNavigate, currentView, user, authLoading, onSignIn, onSignOut }: TopNavProps) {
  const [open, setOpen] = useState(false);
  const navigate = (view: AppView) => { onNavigate(view); setOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return <header className="site-header print:hidden"><div className="nav-container">
    <button className="brand" onClick={() => navigate('home')} aria-label="Beranda TKA"><span className="brand-symbol"><GraduationCap size={25} strokeWidth={1.9} /></span><span className="brand-name">TKA<span>Tes Kemampuan Akademik</span></span></button>
    <nav className={open ? 'main-nav nav-open' : 'main-nav'} aria-label="Navigasi utama">{[{view:'home', text:'Beranda', icon:LayoutGrid},{view:'student',text:'Portal Peserta',icon:GraduationCap},{view:'guide',text:'Panduan',icon:BookOpen}].map(({view,text,icon:Icon}) => <button key={view} className={currentView === view ? 'nav-link active' : 'nav-link'} onClick={() => navigate(view as AppView)} aria-current={currentView === view ? 'page' : undefined}><Icon size={16} />{text}</button>)}</nav>
    <div className="nav-right"><span className="nav-divider" /><button className="admin-login" onClick={user ? onSignOut : onSignIn} disabled={authLoading}>{user ? <LogOut size={16} /> : <ShieldCheck size={16} />}{authLoading ? 'Memuat...' : user ? 'Keluar Admin' : 'Masuk Admin'}<ArrowUpRight size={15} /></button><button className="mobile-menu" aria-label="Buka menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button></div>
  </div></header>;
}
