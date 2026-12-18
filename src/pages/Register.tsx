import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { authAPI } from '../api/client';

type RegisterProps = { onRegister: (user: { id?: number; name: string; email: string; avatar?: string; role?: string }) => void };
type RegistrationData = { name: string; username: string; phone: string; password: string; avatar?: string; referral?: string; salesExecutive?: string; dateOfBirth?: string; role: 'agent' | 'member' };

export default function Register({ onRegister }: RegisterProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState<'details' | 'rules'>('details');
  const [pending, setPending] = useState<RegistrationData | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [signature, setSignature] = useState('');
  const [agreementDate, setAgreementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [registrationChallenge, setRegistrationChallenge] = useState('');
  const [registrationOtp, setRegistrationOtp] = useState('');
  const [atcs, setAtcs] = useState<{ name: string; email: string; phone?: string }[]>([]);
  const [atcSearch, setAtcSearch] = useState('');
  const [consultantId] = useState(() => `TM-${Math.floor(100000 + Math.random() * 900000)}`);
  const referral = new URLSearchParams(location.search).get('ref') || '';
  const isMemberRegistration = new URLSearchParams(location.search).get('type') === 'member';
  useEffect(() => { if (isMemberRegistration) authAPI.listAtcs().then(setAtcs).catch(() => setAtcs([])); }, [isMemberRegistration]);
  const filteredAtcs = atcs.filter((atc) => `${atc.name} ${atc.email}`.toLowerCase().includes(atcSearch.toLowerCase()));

  const readFile = (file?: File) => new Promise<string | undefined>((resolve, reject) => {
    if (!file) return resolve(undefined);
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxSize = 512;
      const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('Failed to process profile picture'));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('Failed to read profile picture')); };
    image.src = objectUrl;
  });

  const continueToRules = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('');
    const form = event.currentTarget;
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value.trim();
    try {
      const avatar = await readFile((form.elements.namedItem('registerAvatar') as HTMLInputElement).files?.[0]);
      setPending({ name: value('registerName'), username: value('registerUsername'), phone: value('registerPhone'), password: value('registerPassword'), avatar, referral: value('referralCode'), salesExecutive: value('salesExecutive'), dateOfBirth: isMemberRegistration ? value('dateOfBirth') : undefined, role: isMemberRegistration ? 'member' : 'agent' });
      setStep('rules');
    } catch (err) { setError(err instanceof Error ? err.message : 'Please check your details'); }
  };

  const submitRegistration = async () => {
    if (!pending || !agreed) return;
    setLoading(true); setError('');
    try {
      if (isMemberRegistration) {
        const response = await authAPI.register(pending.name, pending.username, pending.phone, pending.password, pending.avatar, pending.referral, true, consultantId, pending.salesExecutive, pending.dateOfBirth, 'member');
        onRegister(response.user); navigate('/dashboard');
        return;
      }
      if (!registrationChallenge) {
        const sent = await authAPI.sendRegistrationOtp({ name: pending.name, username: pending.username, phone: pending.phone, password: pending.password, avatar: pending.avatar, referralCode: pending.referral || undefined, termsAccepted: true, consultantId, salesExecutive: pending.salesExecutive, dateOfBirth: pending.dateOfBirth, role: pending.role });
        setRegistrationChallenge(sent.challengeId); setError(`Enter the OTP sent to ${sent.maskedEmail}.`); setLoading(false); return;
      }
      const response = await authAPI.verifyRegistrationOtp(registrationChallenge, registrationOtp);
      onRegister(response.user); navigate('/dashboard');
    } catch (err) { setError(err instanceof Error ? err.message : 'Registration failed'); setLoading(false); }
  };

  const downloadAgreement = () => {
    const agreement = `TRAVELMITHRA ASSOCIATE TRAVEL CONSULTANT AGREEMENT\n\nConsultant ID: ${consultantId}\n\nI acknowledge that I have read and agree to the Travelmithra agent rules and regulations. I agree to provide accurate customer and booking information, protect customer privacy, represent Travelmithra honestly, follow approved pricing and payment procedures, and accept responsibility for activity performed through my account.\n\nRules version: agent-rules-v1\nAgreement status: Accepted upon submission\n\nConsultant name: ${pending?.name || ''}\nEmail: ${pending?.username || ''}\nPhone number: ${pending?.phone || ''}\nSignature: ${signature}\nDate: ${agreementDate}\n\nFor administrative and legal records, this agreement is submitted to Travelmithra when registration is completed.`;
    const blob = new Blob([agreement], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `Travelmithra-Agreement-${consultantId}.txt`; link.click(); URL.revokeObjectURL(url);
  };

  return <section className={`auth-page ${step === 'rules' ? 'rules-auth-page' : ''}`}><div className={step === 'rules' ? 'rules-card' : 'card auth-card compact-register-card'}>
    {step === 'details' ? <>
      <p className="section-kicker">Join Travelmithra</p><h3>Create your account</h3><p className="auth-copy">{isMemberRegistration ? 'Register as a Travelmithra member.' : 'Enter your details to apply as an agent.'}</p>
      {error && <div className="error-message">{error}</div>}
      <form onSubmit={continueToRules}>
        <label htmlFor="registerName">Member name</label><input id="registerName" name="registerName" type="text" placeholder="Your name" required />
        <label htmlFor="consultantId">Consultant ID</label><input id="consultantId" name="consultantId" type="text" value={consultantId} readOnly aria-label="Automatically generated consultant ID" />
        <label htmlFor="registerPhone">Phone number</label><input id="registerPhone" name="registerPhone" type="tel" placeholder="Your phone number" required />
        {isMemberRegistration && <><label htmlFor="dateOfBirth">Date of birth</label><input id="dateOfBirth" name="dateOfBirth" type="date" required /></>}
        <label htmlFor="salesExecutive">{isMemberRegistration ? 'ATC Name' : 'Team Lead'}</label>{isMemberRegistration ? <><input id="salesExecutive" name="salesExecutive" type="search" list="atc-options" value={atcSearch} onChange={(event) => setAtcSearch(event.target.value)} placeholder="Search and select ATC" required /><datalist id="atc-options">{filteredAtcs.map((atc) => <option key={atc.email} value={atc.name}>{atc.email}{atc.phone ? ` — ${atc.phone}` : ''}</option>)}</datalist></> : <select id="salesExecutive" name="salesExecutive" defaultValue="" required><option value="" disabled>Select Team Lead</option><option value="SANJU">SANJU</option><option value="UMA MAHESHWARI">UMA MAHESHWARI</option><option value="SHARNYA">SHARNYA</option><option value="ASWIN">ASWIN</option><option value="DEVIKA">DEVIKA</option><option value="BISMI">BISMI</option></select>}
        <label htmlFor="referralCode">Referral link or code <span className="optional-label">(optional)</span></label><input id="referralCode" name="referralCode" type="text" defaultValue={referral} placeholder="Paste referral link or code" autoComplete="off" /><small className="field-hint">If someone shared a Travelmithra referral link, paste it here.</small>
        <label htmlFor="registerUsername">Email address</label><input id="registerUsername" name="registerUsername" type="email" placeholder="agent@example.com" required />
        <label htmlFor="registerPassword">Password</label><input id="registerPassword" name="registerPassword" type="password" placeholder="Choose a password" required />
        <label htmlFor="registerAvatar">Profile picture</label><label className="file-input-wrapper" htmlFor="registerAvatar"><input id="registerAvatar" name="registerAvatar" type="file" accept="image/*" /><span className="file-input-icon">Choose profile image</span></label>
        <button type="submit" className="primary-btn">Continue to rules</button>
      </form>
      <p className="auth-switch">Already have an account? <Link to="/login">Login</Link></p>
    </> : <>
      <p className="section-kicker">Agent application</p><h3>Rules &amp; regulations</h3>
      <div className="agent-rules handbook-frame"><iframe title="Associate Travel Consultant Handbook" scrolling="no" src="/associate-travel-consultant-handbook.pdf#toolbar=0&navpanes=0&scrollbar=1&statusbar=0&view=FitH&zoom=page-width" /></div>
      <p className="handbook-download"><a href="/associate-travel-consultant-handbook.pdf" download="Travelmithra-Associate-Travel-Consultant-Handbook.pdf">Save handbook</a></p>
      <div className="agreement-fields">
        <label>Consultant name<input value={pending?.name || ''} readOnly /></label>
        <label>Email address<input value={pending?.username || ''} readOnly /></label>
        <label>Signature<input value={signature} onChange={(event) => setSignature(event.target.value)} placeholder="Type your full name as signature" required /></label>
        <label>Date<input type="date" value={agreementDate} onChange={(event) => setAgreementDate(event.target.value)} required /></label>
      </div>
      {error && <div className="error-message">{error}</div>}
      <label className="rules-consent"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} /> I have read and agree to the agent rules and regulations.</label>
      <button type="button" className="primary-btn" disabled={!agreed || loading} onClick={submitRegistration}>{loading ? 'Submitting application...' : 'Agree & submit application'}</button>
      {registrationChallenge && <input value={registrationOtp} onChange={(event) => setRegistrationOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" maxLength={6} placeholder="Enter email OTP" aria-label="Registration email OTP" />}
      <button type="button" className="secondary-btn" onClick={() => setStep('details')}>Back to details</button>
    </>}
  </div></section>;
}
