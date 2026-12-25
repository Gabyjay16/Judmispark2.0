import React, { useCallback, useEffect, useState } from 'react';
import { useDeepLinkGlow } from '../utils/deepLinkGlow';
import {
  PiggyBank, Users, ArrowLeft, Plus, Bell, Wallet, Calendar, Clock,
  Check, X, TrendingUp, ShieldCheck, MessageCircle, Share2, Copy,
  CheckCircle2, AlertCircle, Crown, Target, RefreshCw, Send, Lock
} from 'lucide-react';
import { useTranslation } from '../utils/i18n';
import { UserProfile, DjangiGroup, PersonalDjangiContract, DjangiAuditLog, DjangiFrequency } from '../types';
import { formatMoney, getCurrencyMeta, cfaToLocalAmount, localToCfaAmount } from '../utils/currency';

type View = 'select' | 'personal' | 'group' | 'group-detail';

interface DjangiViewProps {
  currentUser: UserProfile;
  isGuest?: boolean;
  initialGroupCode?: string | null;
  onInitialGroupHandled?: () => void;
  onRequireRegistration?: (tier: 'simple' | 'full') => void;
  onRefreshUser?: () => void;
}

const FREQ_LABEL: Record<DjangiFrequency, string> = {
  daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly'
};

export const DjangiView: React.FC<DjangiViewProps> = ({
  currentUser, isGuest = false, initialGroupCode, onInitialGroupHandled,
  onRequireRegistration, onRefreshUser
}) => {
  const { lang } = useTranslation();
  const { glowProps } = useDeepLinkGlow();
  const tx = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const currency = getCurrencyMeta(currentUser);

  const [view, setView] = useState<View>('select');
  const [contracts, setContracts] = useState<PersonalDjangiContract[]>([]);
  const [groups, setGroups] = useState<DjangiGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<DjangiGroup | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Forms
  const [pTitle, setPTitle] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pFreq, setPFreq] = useState<DjangiFrequency>('monthly');
  const [pIntervals, setPIntervals] = useState('30');
  const [showPersonalForm, setShowPersonalForm] = useState(false);
  const [gType, setGType] = useState<'rotational' | 'target'>('rotational');
  const [gName, setGName] = useState('');
  const [gDesc, setGDesc] = useState('');
  const [gAmount, setGAmount] = useState('');
  const [gFreq, setGFreq] = useState<DjangiFrequency>('monthly');
  const [gMax, setGMax] = useState('10');
  const [gTarget, setGTarget] = useState('');
  const [gPayout, setGPayout] = useState<'random' | 'manual' | 'agreed'>('random');
  const [gDistribution, setGDistribution] = useState<'equal' | 'pro_rata' | 'predetermined'>('equal');
  const [gRules, setGRules] = useState('');
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [inviteUser, setInviteUser] = useState('');
  const [copied, setCopied] = useState(false);
  const [acceptContract, setAcceptContract] = useState(false);

  const notify = (message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
    setTimeout(() => setNotice(null), 4000);
  };

  const requireFull = () => {
    if (isGuest || currentUser.registrationTier !== 'full') {
      onRequireRegistration?.('full');
      return false;
    }
    return true;
  };

  const loadPersonal = useCallback(async () => {
    if (isGuest) return;
    setLoading(true);
    try {
      const r = await fetch('/api/djangi/personal', { credentials: 'same-origin', cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(d.contracts)) setContracts(d.contracts);
    } catch { /* offline */ } finally { setLoading(false); }
  }, [isGuest]);

  const loadGroups = useCallback(async () => {
    if (isGuest) return;
    setLoading(true);
    try {
      const r = await fetch('/api/djangi/groups', { credentials: 'same-origin', cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(d.groups)) setGroups(d.groups);
    } catch { /* offline */ } finally { setLoading(false); }
  }, [isGuest]);

  const loadGroupDetail = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/djangi/groups?id=${encodeURIComponent(id)}`, { credentials: 'same-origin', cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.group) { setDetail(d); setSelectedGroup(d.group); }
    } catch { /* offline */ }
  }, []);

  useEffect(() => {
    if (view === 'personal') loadPersonal();
    if (view === 'group') loadGroups();
  }, [view, loadPersonal, loadGroups]);

  // Shared invite link: resolve the group by share code (public preview).
  useEffect(() => {
    if (!initialGroupCode) return;
    void (async () => {
      try {
        const r = await fetch(`/api/djangi/groups?code=${encodeURIComponent(initialGroupCode)}`, { credentials: 'same-origin', cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.group) {
          setSelectedGroup({ ...d.group, members: d.group.members || [] } as DjangiGroup);
          setDetail({ group: d.group, contributions: [], schedules: [], payouts: [], ledger: [], approvals: [], audit: [] });
          setView('group-detail');
        } else {
          notify(tx('Invite link not found.', 'Lien d’invitation introuvable.'), 'error');
        }
      } catch { notify(tx('Could not open invite link.', 'Impossible d’ouvrir le lien.'), 'error'); }
      onInitialGroupHandled?.();
    })();
  }, [initialGroupCode]);

  const apiPost = async (path: string, body: Record<string, unknown>) => {
    const r = await fetch(path, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d?.error || tx('Operation failed.', 'Opération échouée.'));
    return d;
  };

  const handleCreatePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireFull()) return;
    const amount = Math.round(localToCfaAmount(Number(pAmount) || 0, currentUser));
    if (!pTitle.trim() || amount < 100) { notify(tx('Enter a title and an amount of at least 100 CFA.', 'Saisissez un titre et un montant d’au moins 100 CFA.'), 'error'); return; }
    try {
      await apiPost('/api/djangi/personal', {
        action: 'create', title: pTitle.trim(), contributionCfa: amount,
        frequency: pFreq, totalIntervals: Math.min(730, Math.max(1, Number(pIntervals) || 30)),
        requestId: crypto.randomUUID()
      });
      notify(tx('Personal Djangi contract created!', 'Contrat Djangi personnel créé !'));
      setShowPersonalForm(false); setPTitle(''); setPAmount('');
      await loadPersonal();
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handlePersonalContribute = async (c: PersonalDjangiContract) => {
    if (!requireFull()) return;
    try {
      const d = await apiPost('/api/djangi/personal', {
        action: 'contribute', contractId: c.id, amountCfa: c.contributionCfa, requestId: crypto.randomUUID()
      });
      notify(d.terminated
        ? tx('Contract terminated after two missed intervals (30% penalty).', 'Contrat résilié après deux échéances manquées (pénalité 30 %).')
        : d.reimbursedCfa > 0
          ? tx(`Contribution saved; ${formatMoney(d.reimbursedCfa, currentUser)} penalty reimbursed.`, `Épargne effectuée ; pénalité de ${formatMoney(d.reimbursedCfa, currentUser)} remboursée.`)
          : tx('Contribution saved!', 'Épargne effectuée !'));
      await loadPersonal();
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handlePersonalWithdraw = async (c: PersonalDjangiContract) => {
    if (!requireFull()) return;
    try {
      const d = await apiPost('/api/djangi/personal', { action: 'withdraw', contractId: c.id });
      notify(tx(`${formatMoney(d.netCfa, currentUser)} released to your wallet ledger.`, `${formatMoney(d.netCfa, currentUser)} crédité dans votre portefeuille.`));
      await loadPersonal();
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireFull()) return;
    const amount = Math.round(localToCfaAmount(Number(gAmount) || 0, currentUser));
    if (!gName.trim() || amount < 100) { notify(tx('Enter a name and a contribution of at least 100 CFA.', 'Saisissez un nom et une contribution d’au moins 100 CFA.'), 'error'); return; }
    try {
      const d = await apiPost('/api/djangi/groups', {
        action: 'create', type: gType, name: gName.trim(), description: gDesc.trim(),
        contributionCfa: amount, frequency: gFreq, maxMembers: Math.max(2, Number(gMax) || 10),
        targetCfa: gType === 'target' ? Math.round(localToCfaAmount(Number(gTarget) || 0, currentUser)) : undefined,
        payoutArrangement: gType === 'rotational' ? gPayout : undefined,
        distribution: gType === 'target' ? gDistribution : undefined,
        rules: gRules.trim(), penaltyConditions: tx('25% penalty on missed contribution', 'Pénalité de 25 % en cas d’échéance manquée')
      });
      notify(tx(`Group created! Share code ${d.shareCode}`, `Groupe créé ! Code ${d.shareCode}`));
      setShowGroupForm(false); setGName(''); setGDesc(''); setGAmount('');
      await loadGroups();
      await loadGroupDetail(d.groupId);
      setView('group-detail');
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handleJoin = async (group: DjangiGroup, token?: string) => {
    if (!requireFull()) return;
    if (!acceptContract) { notify(tx('Accept the group contract first.', 'Acceptez d’abord le contrat du groupe.'), 'error'); return; }
    try {
      await apiPost('/api/djangi/groups', { action: 'accept_invite', groupId: group.id, token: token || '', acceptContract: true });
      notify(tx('You joined the group!', 'Vous avez rejoint le groupe !'));
      await loadGroupDetail(group.id);
      await loadGroups();
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handleInvite = async (group: DjangiGroup) => {
    if (!inviteUser.trim()) return;
    try {
      const d = await apiPost('/api/djangi/groups', {
        action: 'invite', groupId: group.id,
        username: inviteUser.includes('@') || !/^\d+$/.test(inviteUser) ? inviteUser : '',
        phone: /^\d+$/.test(inviteUser) ? inviteUser : ''
      });
      setInviteUser('');
      notify(tx(`Invite created: ${d.link}`, `Invitation créée : ${d.link}`));
      await loadGroupDetail(group.id);
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handleContributeGroup = async (group: DjangiGroup) => {
    if (!requireFull()) return;
    try {
      await apiPost('/api/djangi/groups', {
        action: 'contribute', groupId: group.id, amountCfa: group.contributionCfa, requestId: crypto.randomUUID()
      });
      notify(tx('Contribution recorded!', 'Contribution enregistrée !'));
      await loadGroupDetail(group.id);
      await loadGroups();
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handleActivate = async (group: DjangiGroup) => {
    try {
      await apiPost('/api/djangi/groups', { action: 'activate', groupId: group.id });
      notify(tx('Group activated!', 'Groupe activé !'));
      await loadGroupDetail(group.id);
      await loadGroups();
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handleRemind = async (group: DjangiGroup) => {
    try {
      const d = await apiPost('/api/djangi/groups', { action: 'remind', groupId: group.id });
      notify(tx(`Reminders sent to ${d.sent} members.`, `Rappels envoyés à ${d.sent} membres.`));
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const handlePayout = async (group: DjangiGroup, beneficiary: string, round: number, amount: number) => {
    try {
      const d = await apiPost('/api/djangi/groups', {
        action: 'payout', groupId: group.id, round, beneficiaryId: beneficiary,
        amountCfa: amount, requestId: crypto.randomUUID()
      });
      notify(tx(`Payout of ${formatMoney(d.amountCfa, currentUser)} allocated to the beneficiary.`, `Paiement de ${formatMoney(d.amountCfa, currentUser)} alloué au bénéficiaire.`));
      await loadGroupDetail(group.id);
      await loadGroups();
    } catch (e: any) { notify(e.message, 'error'); }
  };

  const shareGroup = async (group: DjangiGroup) => {
    const url = `${window.location.origin}/?group=${encodeURIComponent(group.shareCode)}`;
    const text = `${group.name} — ${tx('Join my Djangi group on JudmiSpark', 'Rejoignez mon groupe Djangi sur JudmiSpark')}`;
    if (navigator.share) {
      await navigator.share({ title: group.name, text, url }).catch(() => undefined);
    } else {
      try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); setTimeout(() => setCopied(false), 1800); notify(tx('Link copied!', 'Lien copié !')); }
      catch { notify(url); }
    }
  };

  const totalCollected = groups.reduce((s, g) => s + (g.totalCollectedCfa || 0), 0);
  const totalSaved = contracts.reduce((s, c) => s + (c.savedCfa || 0), 0);


  return (
    <div id="djangi-view" className="max-w-md mx-auto w-full px-3 pt-2 pb-6 space-y-4">
      {notice && (
        <div className={`fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-md shadow-xl p-3 rounded-2xl text-xs flex items-center gap-2 ${
          notice.type === 'success' ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-rose-50 border border-rose-200 text-rose-700'
        }`}>
          {notice.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{notice.message}</span>
        </div>
      )}

      {view === 'select' && (
        <>
          <div className="bg-gradient-to-br from-[#FF4A70] to-[#FF874F] rounded-3xl p-5 text-white shadow-lg">
            <div className="flex items-center gap-2"><PiggyBank size={22} /><span className="text-[11px] font-bold uppercase tracking-widest opacity-90">JudmiSpark Wallet</span></div>
            <h1 className="text-xl font-black mt-2">{tx('Welcome to JudmiSpark Djangi', 'Bienvenue sur JudmiSpark Djangi')}</h1>
            <p className="text-xs opacity-90 mt-1">{tx('Save individually or achieve your financial goals together.', 'Épargnez seul ou atteignez vos objectifs financiers ensemble.')}</p>
          </div>

          <button onClick={() => { setView('personal'); loadPersonal(); }} className="w-full text-left bg-white border border-[#EFE3DB] rounded-3xl p-5 shadow-sm hover:border-[#FF4A70]/40 transition cursor-pointer">
            <div className="w-12 h-12 rounded-2xl bg-[#FF4A70]/10 text-[#FF4A70] flex items-center justify-center"><Wallet size={22} /></div>
            <h2 className="text-base font-black text-[#2D151E] mt-3">{tx('Personal Djangi', 'Djangi Personnel')}</h2>
            <p className="text-[11px] text-[#8A767E] leading-relaxed mt-1">{tx('Save individually by choosing your contribution amount, frequency and maturity date. Missed contributions attract a 25% penalty, refunded if you catch up; two missed intervals terminate the contract with a 30% penalty.', 'Épargnez seul en choisissant le montant, la fréquence et la date d’échéance. Une échéance manquée entraîne une pénalité de 25 %, remboursée si vous rattrapez ; deux échéances manquées résilient le contrat avec une pénalité de 30 %.')}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 py-2 px-4 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold">{tx('Create Personal Djangi', 'Créer un Djangi personnel')} <Plus size={13} /></span>
          </button>

          <button onClick={() => { setView('group'); loadGroups(); }} className="w-full text-left bg-white border border-[#EFE3DB] rounded-3xl p-5 shadow-sm hover:border-[#FF4A70]/40 transition cursor-pointer">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><Users size={22} /></div>
            <h2 className="text-base font-black text-[#2D151E] mt-3">{tx('Group Djangi', 'Djangi de Groupe')}</h2>
            <p className="text-[11px] text-[#8A767E] leading-relaxed mt-1">{tx('Save together with friends, family, colleagues or others through organised group savings — rotational or target savings.', 'Épargnez avec vos amis, votre famille ou vos collègues grâce à une épargne collective organisée — tournante ou à objectif.')}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 py-2 px-4 rounded-full bg-[#2D151E] text-white text-xs font-extrabold">{tx('Create or Join Group Djangi', 'Créer ou rejoindre un groupe')} <Plus size={13} /></span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 text-center">
              <p className="text-[10px] text-[#8A767E]">{tx('My personal savings', 'Mon épargne personnelle')}</p>
              <p className="text-sm font-black text-[#2D151E] mt-1">{formatMoney(totalSaved, currentUser)}</p>
            </div>
            <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 text-center">
              <p className="text-[10px] text-[#8A767E]">{tx('Group contributions', 'Contributions de groupe')}</p>
              <p className="text-sm font-black text-[#2D151E] mt-1">{formatMoney(totalCollected, currentUser)}</p>
            </div>
          </div>

          <p className="text-[10px] text-center text-[#8A767E] leading-relaxed">
            {tx('Group funds are recorded in a secure accounting ledger. JudmiSpark cannot hold pooled money itself; payouts are sent 1:1 to members’ MoMo through the wallet payout flow.', 'Les fonds du groupe sont enregistrés dans un registre comptable sécurisé. JudmiSpark ne détient pas lui-même les fonds collectifs ; les paiements sont envoyés 1:1 au MoMo des membres via le portefeuille.')}
          </p>
        </>
      )}

      {view === 'personal' && (
        <>
          <div className="flex items-center gap-2">
            <button onClick={() => setView('select')} className="p-2 rounded-full bg-white border border-[#E5D7CE] cursor-pointer"><ArrowLeft size={16} /></button>
            <h2 className="text-lg font-black text-[#2D151E]">{tx('Personal Djangi', 'Djangi Personnel')}</h2>
          </div>
          <button onClick={() => setShowPersonalForm((v) => !v)} className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5">
            {showPersonalForm ? <X size={15} /> : <Plus size={15} />}{showPersonalForm ? tx('Cancel', 'Annuler') : tx('New contract', 'Nouveau contrat')}
          </button>

          {showPersonalForm && (
            <form onSubmit={handleCreatePersonal} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3">
              <div>
                <label className="text-[10px] font-bold text-[#8A767E] uppercase">{tx('Contract title', 'Titre du contrat')}</label>
                <input value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder={tx('e.g. Emergency fund', 'ex. Fonds d’urgence')} className="w-full mt-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-[#8A767E] uppercase">{tx('Per interval', 'Par échéance')} ({currency.label})</label>
                  <input type="number" min={1} value={pAmount} onChange={(e) => setPAmount(e.target.value)} className="w-full mt-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#8A767E] uppercase">{tx('Intervals', 'Échéances')}</label>
                  <input type="number" min={1} max={730} value={pIntervals} onChange={(e) => setPIntervals(e.target.value)} className="w-full mt-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs" />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-[#8A767E] uppercase">{tx('Frequency', 'Fréquence')}</label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  {(['daily', 'weekly', 'monthly'] as DjangiFrequency[]).map((f) => (
                    <button key={f} type="button" onClick={() => setPFreq(f)} className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${pFreq === f ? 'bg-[#FF4A70] text-white border-[#FF4A70]' : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'}`}>{FREQ_LABEL[f]}</button>
                  ))}
                </div>
              </div>
              <button type="submit" className="w-full py-3 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer">{tx('Create contract', 'Créer le contrat')}</button>
              <p className="text-[10px] text-[#8A767E] leading-relaxed">{tx('No withdrawal before maturity. A 25% penalty applies to shortfalls; two missed intervals terminate with a 30% penalty.', 'Aucun retrait avant l’échéance. Une pénalité de 25 % s’applique aux insuffisances ; deux échéances manquées résilient avec 30 % de pénalité.')}</p>
            </form>
          )}

          {loading && <p className="text-center text-xs text-[#8A767E]">{tx('Loading…', 'Chargement…')}</p>}
          {!loading && contracts.length === 0 && <div className="bg-white border border-[#EFE3DB] rounded-3xl p-6 text-center text-xs text-[#8A767E]">{tx('No personal contracts yet.', 'Aucun contrat personnel pour le moment.')}</div>}
          {contracts.map((c) => {
            const progress = Math.min(100, Math.round((c.savedCfa / (c.contributionCfa * c.totalIntervals)) * 100)) || 0;
            return (
              <div key={c.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="text-sm font-black text-[#2D151E]">{c.title}</p><p className="text-[10px] text-[#8A767E]">{FREQ_LABEL[c.frequency]} · {c.completedIntervals}/{c.totalIntervals} {tx('intervals', 'échéances')}</p></div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${c.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{c.status}</span>
                </div>
                <div className="h-2 rounded-full bg-[#FAF4F0] overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-[#F73B66] to-emerald-500" style={{ width: `${progress}%` }} /></div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><p className="text-[10px] text-[#8A767E]">{tx('Saved', 'Épargné')}</p><p className="text-xs font-bold text-[#2D151E]">{formatMoney(c.savedCfa, currentUser)}</p></div>
                  <div><p className="text-[10px] text-[#8A767E]">{tx('Penalty', 'Pénalité')}</p><p className="text-xs font-bold text-rose-600">{formatMoney(c.penaltyCfa, currentUser)}</p></div>
                  <div><p className="text-[10px] text-[#8A767E]">{tx('Missed', 'Manquées')}</p><p className="text-xs font-bold text-[#2D151E]">{c.missedIntervals}</p></div>
                </div>
                {c.nextDueDate && <p className="text-[10px] text-[#8A767E] flex items-center gap-1"><Clock size={11} /> {tx('Next due', 'Prochaine échéance')}: {new Date(c.nextDueDate).toLocaleDateString()}</p>}
                <div className="flex gap-2">
                  {c.status === 'active' && <button onClick={() => handlePersonalContribute(c)} className="flex-1 py-2 rounded-full bg-[#FF4A70] text-white text-xs font-bold cursor-pointer">{tx('Contribute', 'Cotiser')} {formatMoney(c.contributionCfa, currentUser)}</button>}
                  {c.status !== 'active' && c.savedCfa > 0 && <button onClick={() => handlePersonalWithdraw(c)} className="flex-1 py-2 rounded-full bg-[#2D151E] text-white text-xs font-bold cursor-pointer">{tx('Withdraw', 'Retirer')}</button>}
                </div>
              </div>
            );
          })}
        </>
      )}

      {view === 'group' && (
        <>
          <div className="flex items-center gap-2">
            <button onClick={() => setView('select')} className="p-2 rounded-full bg-white border border-[#E5D7CE] cursor-pointer"><ArrowLeft size={16} /></button>
            <h2 className="text-lg font-black text-[#2D151E]">{tx('Group Djangi', 'Djangi de Groupe')}</h2>
          </div>
          <button onClick={() => setShowGroupForm((v) => !v)} className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5">
            {showGroupForm ? <X size={15} /> : <Plus size={15} />}{showGroupForm ? tx('Cancel', 'Annuler') : tx('Create a group', 'Créer un groupe')}
          </button>

          {showGroupForm && (
            <form onSubmit={handleCreateGroup} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setGType('rotational')} className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${gType === 'rotational' ? 'bg-[#FF4A70] text-white border-[#FF4A70]' : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'}`}>{tx('Rotational', 'Tournant')}</button>
                <button type="button" onClick={() => setGType('target')} className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${gType === 'target' ? 'bg-[#FF4A70] text-white border-[#FF4A70]' : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'}`}>{tx('Target savings', 'Épargne à objectif')}</button>
              </div>
              <p className="text-[10px] text-[#8A767E]">{gType === 'rotational' ? tx('A tontine: each round, one member receives the collection until everyone has had a turn.', 'Une tontine : à chaque tour, un membre reçoit la collecte jusqu’à ce que chacun ait eu son tour.') : tx('Members save together towards a shared target, then distribute per the agreed method.', 'Les membres épargnent ensemble vers un objectif commun, puis répartissent selon la méthode convenue.')}</p>
              <input value={gName} onChange={(e) => setGName(e.target.value)} placeholder={tx('Group name', 'Nom du groupe')} className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs" />
              <textarea value={gDesc} onChange={(e) => setGDesc(e.target.value)} rows={2} placeholder={tx('Description (optional)', 'Description (facultatif)')} className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs resize-none" />
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-[10px] font-bold text-[#8A767E]">{tx('Per member', 'Par membre')} ({currency.label})</label><input type="number" min={1} value={gAmount} onChange={(e) => setGAmount(e.target.value)} className="w-full mt-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs" /></div>
                <div><label className="text-[10px] font-bold text-[#8A767E]">{tx('Max members', 'Membres max')}</label><input type="number" min={2} value={gMax} onChange={(e) => setGMax(e.target.value)} className="w-full mt-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs" /></div>
              </div>
              {gType === 'target' && <div><label className="text-[10px] font-bold text-[#8A767E]">{tx('Target amount', 'Montant cible')} ({currency.label})</label><input type="number" min={1} value={gTarget} onChange={(e) => setGTarget(e.target.value)} className="w-full mt-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs" /></div>}
              <div>
                <label className="text-[10px] font-bold text-[#8A767E]">{tx('Frequency', 'Fréquence')}</label>
                <div className="grid grid-cols-3 gap-2 mt-1">{(['daily','weekly','monthly'] as DjangiFrequency[]).map((f) => <button key={f} type="button" onClick={() => setGFreq(f)} className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${gFreq === f ? 'bg-[#FF4A70] text-white border-[#FF4A70]' : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'}`}>{FREQ_LABEL[f]}</button>)}</div>
              </div>
              {gType === 'rotational' && (
                <div>
                  <label className="text-[10px] font-bold text-[#8A767E]">{tx('Payout order', 'Ordre de paiement')}</label>
                  <div className="grid grid-cols-3 gap-2 mt-1">{(['random','manual','agreed'] as const).map((p) => <button key={p} type="button" onClick={() => setGPayout(p)} className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${gPayout === p ? 'bg-[#FF4A70] text-white border-[#FF4A70]' : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'}`}>{p === 'random' ? tx('Random', 'Aléatoire') : p === 'manual' ? tx('Manual', 'Manuel') : tx('Agreed', 'Convenu')}</button>)}</div>
                </div>
              )}
              {gType === 'target' && (
                <div>
                  <label className="text-[10px] font-bold text-[#8A767E]">{tx('Distribution', 'Répartition')}</label>
                  <div className="grid grid-cols-3 gap-2 mt-1">{(['equal','pro_rata','predetermined'] as const).map((p) => <button key={p} type="button" onClick={() => setGDistribution(p)} className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${gDistribution === p ? 'bg-[#FF4A70] text-white border-[#FF4A70]' : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'}`}>{p === 'equal' ? tx('Equal', 'Égale') : p === 'pro_rata' ? tx('By contribution', 'Proportionnelle') : tx('Agreed', 'Convenue')}</button>)}</div>
                </div>
              )}
              <textarea value={gRules} onChange={(e) => setGRules(e.target.value)} rows={2} placeholder={tx('Group rules (optional)', 'Règles du groupe (facultatif)')} className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs resize-none" />
              <button type="submit" className="w-full py-3 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer">{tx('Create group', 'Créer le groupe')}</button>
            </form>
          )}

          {loading && <p className="text-center text-xs text-[#8A767E]">{tx('Loading…', 'Chargement…')}</p>}
          {!loading && groups.length === 0 && <div className="bg-white border border-[#EFE3DB] rounded-3xl p-6 text-center text-xs text-[#8A767E]">{tx('No groups yet. Create one or join with an invite link.', 'Aucun groupe. Créez-en un ou rejoignez via un lien.')}</div>}
          {groups.map((g) => (
            <button key={g.id} onClick={() => { loadGroupDetail(g.id); setView('group-detail'); }} className={`w-full text-left bg-white border border-[#EFE3DB] rounded-3xl p-4 cursor-pointer ${glowProps([g.id, (g as any).shareCode]).className}`} onClickCapture={glowProps([g.id, (g as any).shareCode]).onClickCapture}>
              <div className="flex items-start justify-between gap-2">
                <div><p className="text-sm font-black text-[#2D151E]">{g.name}</p><p className="text-[10px] text-[#8A767E]">{g.type === 'rotational' ? tx('Rotational', 'Tournant') : tx('Target', 'Objectif')} · {FREQ_LABEL[g.frequency]} · {formatMoney(g.contributionCfa, currentUser)}</p></div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] text-[#2D151E]">{g.status.replace('_', ' ')}</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#FAF4F0] overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-[#F73B66] to-emerald-500" style={{ width: `${g.type === 'target' && g.targetCfa ? Math.min(100, Math.round((g.totalCollectedCfa / g.targetCfa) * 100)) : Math.min(100, (g.currentRound / Math.max(1, g.members.length || 1)) * 100)}%` }} /></div>
              <div className="flex items-center justify-between mt-2 text-[10px] text-[#8A767E]"><span>{g.members.length}/{g.maxMembers} {tx('members', 'membres')}</span><span className="font-bold text-[#2D151E]">{formatMoney(g.totalCollectedCfa, currentUser)} {tx('collected', 'collecté')}</span></div>
            </button>
          ))}
        </>
      )}

      {view === 'group-detail' && selectedGroup && (
        <>
          <div className="flex items-center gap-2">
            <button onClick={() => { setView('group'); setSelectedGroup(null); setDetail(null); }} className="p-2 rounded-full bg-white border border-[#E5D7CE] cursor-pointer"><ArrowLeft size={16} /></button>
            <h2 className="text-base font-black text-[#2D151E] truncate">{selectedGroup.name}</h2>
          </div>

          <div className="bg-gradient-to-br from-[#FF4A70] to-[#FF874F] rounded-3xl p-4 text-white">
            <div className="flex items-center justify-between"><span className="text-[11px] font-bold uppercase tracking-wider opacity-90">{selectedGroup.type === 'rotational' ? tx('Rotational Djangi', 'Djangi tournant') : tx('Target savings', 'Épargne à objectif')}</span><span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20">{selectedGroup.status.replace('_', ' ')}</span></div>
            <p className="text-2xl font-black mt-2">{formatMoney(selectedGroup.totalCollectedCfa, currentUser)}</p>
            <p className="text-[11px] opacity-90">{tx('Total collected', 'Total collecté')}{selectedGroup.targetCfa ? ` / ${formatMoney(selectedGroup.targetCfa, currentUser)}` : ''}</p>
            <div className="mt-3 h-2 rounded-full bg-white/30 overflow-hidden"><div className="h-full rounded-full bg-white" style={{ width: `${selectedGroup.targetCfa ? Math.min(100, Math.round((selectedGroup.totalCollectedCfa / selectedGroup.targetCfa) * 100)) : Math.min(100, (selectedGroup.currentRound / Math.max(1, selectedGroup.members.length || 1)) * 100)}%` }} /></div>
          </div>

          <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between"><p className="text-xs font-bold text-[#2D151E]">{tx('Share code', 'Code de partage')}</p><span className="font-mono font-black text-[#FF4A70]">{selectedGroup.shareCode}</span></div>
            <div className="flex gap-2">
              <button onClick={() => shareGroup(selectedGroup)} className="flex-1 py-2 rounded-full bg-[#2D151E] text-white text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1"><Share2 size={13} />{tx('Share invite', 'Partager')}</button>
              {copied && <span className="text-[10px] text-emerald-600 flex items-center"><Check size={12} /></span>}
            </div>
          </div>

          {selectedGroup.adminId === currentUser.id && (
            <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
              <p className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5"><Crown size={14} className="text-amber-500" />{tx('Administrator', 'Administrateur')}</p>
              <div className="flex gap-2">
                <input value={inviteUser} onChange={(e) => setInviteUser(e.target.value)} placeholder={tx('Username or phone', 'Pseudo ou téléphone')} className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs" />
                <button onClick={() => handleInvite(selectedGroup)} className="py-2 px-3 rounded-full bg-[#FF4A70] text-white text-[11px] font-bold cursor-pointer"><Send size={13} /></button>
              </div>
              <div className="flex gap-2 flex-wrap">
                {selectedGroup.status === 'recruiting' && <button onClick={() => handleActivate(selectedGroup)} className="py-2 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">{tx('Activate group', 'Activer le groupe')}</button>}
                <button onClick={() => handleRemind(selectedGroup)} className="py-2 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] font-bold cursor-pointer flex items-center gap-1"><Bell size={12} />{tx('Send reminders', 'Envoyer des rappels')}</button>
              </div>
            </div>
          )}

          <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
            <p className="text-xs font-bold text-[#2D151E]">{tx('Members', 'Membres')} ({selectedGroup.members.length})</p>
            {selectedGroup.members.map((m) => (
              <div key={m.userId} className="flex items-center justify-between text-[11px] border-b border-[#F2E7DF] pb-1.5 last:border-0">
                <span className="text-[#2D151E]">{m.userName}{m.userId === currentUser.id ? ` (${tx('you', 'vous')})` : ''}</span>
                <span className="text-[#8A767E]">{selectedGroup.type === 'rotational' ? `#${m.payoutPosition}` : ''} · {formatMoney(m.totalContributedCfa, currentUser)}</span>
              </div>
            ))}
          </div>

          {!selectedGroup.members.some((m) => m.userId === currentUser.id && m.status === 'active') && (
            <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
              <p className="text-xs font-bold text-[#2D151E]">{tx('Join this group', 'Rejoindre ce groupe')}</p>
              <label className="flex items-start gap-2 text-[11px] text-[#5C454F] cursor-pointer">
                <input type="checkbox" checked={acceptContract} onChange={(e) => setAcceptContract(e.target.checked)} className="mt-0.5 accent-[#FF4A70]" />
                {tx('I have read and accept the group contract (rules, penalties, payout order and distribution).', 'J’ai lu et j’accepte le contrat du groupe (règles, pénalités, ordre de paiement et répartition).')}
              </label>
              <button onClick={() => handleJoin(selectedGroup)} className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer">{tx('Accept & join', 'Accepter et rejoindre')}</button>
            </div>
          )}

          {selectedGroup.members.some((m) => m.userId === currentUser.id && m.status === 'active') && ['active','payment_pending'].includes(selectedGroup.status) && (
            <button onClick={() => handleContributeGroup(selectedGroup)} className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer">{tx('Contribute', 'Cotiser')} {formatMoney(selectedGroup.contributionCfa, currentUser)}</button>
          )}

          {selectedGroup.type === 'rotational' && selectedGroup.adminId === currentUser.id && selectedGroup.status === 'payout_pending' && (
            <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
              <p className="text-xs font-bold text-[#2D151E]">{tx('Next payout', 'Prochain paiement')}</p>
              {selectedGroup.members.filter((m) => m.status === 'active').map((m) => (
                <button key={m.userId} onClick={() => handlePayout(selectedGroup, m.userId, selectedGroup.currentRound + 1, Math.round(selectedGroup.totalCollectedCfa / Math.max(1, selectedGroup.members.length)))} className="w-full py-2 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] font-bold cursor-pointer">
                  {tx('Pay', 'Payer')} {m.userName} · {formatMoney(Math.round(selectedGroup.totalCollectedCfa / Math.max(1, selectedGroup.members.length)), currentUser)}
                </button>
              ))}
            </div>
          )}

          <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
            <p className="text-xs font-bold text-[#2D151E]">{tx('Contract', 'Contrat')}</p>
            <p className="text-[11px] text-[#5C454F] leading-relaxed">{selectedGroup.rules || tx('Standard Djangi rules apply.', 'Les règles standard Djangi s’appliquent.')}</p>
            <p className="text-[10px] text-[#8A767E] flex items-center gap-1"><ShieldCheck size={11} /> {tx('Contribution', 'Contribution')}: {formatMoney(selectedGroup.contributionCfa, currentUser)} · {FREQ_LABEL[selectedGroup.frequency]} · v{selectedGroup.contractVersion}</p>
            <p className="text-[10px] text-[#8A767E] flex items-center gap-1"><Lock size={11} /> {tx('Group funds are recorded in a secure ledger; confirmed entries cannot be edited or deleted.', 'Les fonds du groupe sont enregistrés dans un registre sécurisé ; les entrées confirmées ne peuvent être modifiées ou supprimées.')}</p>
          </div>

          {detail?.contributions?.length > 0 && (
            <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
              <p className="text-xs font-bold text-[#2D151E]">{tx('Recent contributions', 'Contributions récentes')}</p>
              {detail.contributions.slice(0, 10).map((c: any) => (
                <div key={c.id} className="flex items-center justify-between text-[11px] border-b border-[#F2E7DF] pb-1.5 last:border-0">
                  <span className="text-[#2D151E]">{c.user_name || c.userName}</span>
                  <span className="font-bold text-emerald-700">{formatMoney(c.amount_cfa, currentUser)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
