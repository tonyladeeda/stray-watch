import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { 
  ArrowLeft, Edit2, Check, X, AlertTriangle, 
  ShieldAlert, Clock, Mail, Phone, Award, MessageSquare, Send, UserCheck,
  ArrowRightLeft, Hand, Archive, Image as ImageIcon, Heart, 
  FileText, Upload, Settings, Home, ShieldCheck, Activity, PlusCircle, Trash2
} from 'lucide-react';
import CommentSection from '../components/CommentSection';
import FollowButton from '../components/FollowButton';
import ShareButton from '../components/ShareButton';
import DonationPanel from '../components/DonationPanel'; 
import { SHELTER_DIRECTORY } from '../shelterData';

const STATUS_OPTIONS = [
  'Spotted', 'Lost', 'Stolen', 'Reunited',
  'Rescued', 'In-care', 'Fostered', 'Adopted',
  'Deceased', 'Euthanized'
];

export default function AnimalProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [animal, setAnimal] = useState(null);
  const [sightings, setSightings] = useState([]);
  const [rescue, setRescue] = useState(null); 
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [isVerifiedRescue, setIsVerifiedRescue] = useState(false);
  const [userRescueId, setUserRescueId] = useState(null);

  // Edit State
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({});

  // Handler / Transfer / Delete State
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferEmail, setTransferEmail] = useState('');

  // Private Contact Swap Messaging State
  const [contactMessages, setContactMessages] = useState([]);
  const [isMessagingHandler, setIsMessagingHandler] = useState(false);
  const [messageForm, setMessageForm] = useState({ message: '', sender_contact: '' });
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageSentSuccess, setMessageSentSuccess] = useState(false);
  
  // Foster Match State
  const [suggestedFosters, setSuggestedFosters] = useState([]);

  // Abuse Report State
  const [abuseReportsCount, setAbuseReportsCount] = useState(0);
  const [isReportingAbuse, setIsReportingAbuse] = useState(false);
  const [abuseForm, setAbuseForm] = useState({ category: 'Abuse/Neglect', details: '', agreed: false });
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Care Fund Management State (Rescue Only)
  const [isManagingFund, setIsManagingFund] = useState(false);
  const [fundForm, setFundForm] = useState({ amount: '', description: '' });
  const [existingReceipts, setExistingReceipts] = useState([]);
  const [receiptFiles, setReceiptFiles] = useState([]);
  const [isSubmittingFund, setIsSubmittingFund] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      fetchAnimalData(session);
    });
  }, [id]);

  // Triggers the Foster Match Query whenever 'Foster Needed' is activated
  useEffect(() => {
    if (session?.user?.id === animal?.handler_id && isVerifiedRescue && animal?.available_for_foster && animal?.record_type !== 'Lost') {
      const fetchFosters = async () => {
        const { data } = await supabase
          .from('directory_profiles')
          .select('*')
          .eq('open_to_foster', true)
          .eq('availability_status', 'Available')
          .limit(3);
        if (data) setSuggestedFosters(data);
      };
      fetchFosters();
    }
  }, [session?.user?.id, isVerifiedRescue, animal?.available_for_foster, animal?.handler_id, animal?.record_type]);

  const fetchAnimalData = async (currentSession) => {
    setLoading(true);
    
    const { data: animalData } = await supabase.from('animals').select('*').eq('id', id).single();
    if (animalData) {
      setAnimal(animalData);
      setEditForm({
        ...animalData,
        type: animalData.type || 'Dog',
        gender: animalData.gender || 'Unknown',
        size: animalData.size || 'Unknown'
      });
      setFundForm({
        amount: animalData.funding_goal || '',
        description: animalData.funding_description || ''
      });
      setExistingReceipts(animalData.funding_receipt_urls || []);

      // Resolve rescue via rescue_partner_id first, then handler_id / team membership
      let resolvedRescue = null;
      if (animalData.rescue_partner_id) {
        const { data: partnerRescue } = await supabase
          .from('rescue_partners')
          .select('*')
          .eq('id', animalData.rescue_partner_id)
          .maybeSingle();
        if (partnerRescue) resolvedRescue = partnerRescue;
      }

      if (!resolvedRescue && animalData.handler_id) {
        const { data: handlerRescue } = await supabase
          .from('rescue_partners')
          .select('*')
          .eq('user_id', animalData.handler_id)
          .maybeSingle();

        if (handlerRescue) {
          resolvedRescue = handlerRescue;
        } else {
          const { data: teamMembership } = await supabase
            .from('rescue_team_members')
            .select('rescue_id')
            .eq('user_id', animalData.handler_id)
            .maybeSingle();

          if (teamMembership?.rescue_id) {
            const { data: teamRescue } = await supabase
              .from('rescue_partners')
              .select('*')
              .eq('id', teamMembership.rescue_id)
              .maybeSingle();
            if (teamRescue) resolvedRescue = teamRescue;
          }
        }
      }

      setRescue(resolvedRescue);
    }

    if (currentSession?.user?.id) {
      let verified = false;
      let currentUserRescueId = null;

      const { data: rescueData } = await supabase
        .from('rescue_partners')
        .select('id, is_verified')
        .eq('user_id', currentSession.user.id)
        .maybeSingle();
        
      if (rescueData) {
        currentUserRescueId = rescueData.id;
        if (rescueData.is_verified) verified = true;
      } else {
        const { data: memberData } = await supabase
          .from('rescue_team_members')
          .select('rescue_id')
          .eq('user_id', currentSession.user.id)
          .maybeSingle();

        if (memberData?.rescue_id) {
          currentUserRescueId = memberData.rescue_id;
          const { data: memberRescue } = await supabase
            .from('rescue_partners')
            .select('is_verified')
            .eq('id', memberData.rescue_id)
            .maybeSingle();
          if (memberRescue?.is_verified) verified = true;
        }
      }

      setIsVerifiedRescue(verified);
      setUserRescueId(currentUserRescueId);

      // Fetch private contact messages for this animal (RLS restricts to sender/recipient)
      const { data: msgs } = await supabase
        .from('contact_messages')
        .select('*')
        .eq('animal_id', id)
        .order('created_at', { ascending: false });
      if (msgs) setContactMessages(msgs);
    } else {
      setIsVerifiedRescue(false);
      setUserRescueId(null);
      setContactMessages([]);
    }

    const { data: sightingsData } = await supabase.from('sightings').select('*').eq('animal_id', id).order('created_at', { ascending: false });
    if (sightingsData) setSightings(sightingsData);

    const { count } = await supabase.from('abuse_reports').select('*', { count: 'exact', head: true }).eq('animal_id', id);
    if (count !== null) setAbuseReportsCount(count);

    setLoading(false);
  };

  // Quietly refresh Care Fund total after a Stripe payment without resetting the UI
  const refreshFundsRaised = async () => {
    const { data } = await supabase
      .from('animals')
      .select('funds_raised')
      .eq('id', id)
      .maybeSingle();
    if (data) {
      setAnimal((prev) => (prev ? { ...prev, funds_raised: data.funds_raised } : prev));
    }
  };

  const scheduleFundsRefresh = () => {
    setTimeout(refreshFundsRaised, 2000);
    setTimeout(refreshFundsRaised, 4500);
    setTimeout(refreshFundsRaised, 8000);
  };

  const handleToggle = async (field, currentValue) => {
    const newValue = !currentValue;
    setAnimal({ ...animal, [field]: newValue }); 
    const { error } = await supabase.from('animals').update({ [field]: newValue }).eq('id', animal.id);
    if (error) {
      alert("Failed to update status.");
      setAnimal({ ...animal, [field]: currentValue }); 
    }
  };

  const openManageFundModal = () => {
    setFundForm({
      amount: animal?.funding_goal || '',
      description: animal?.funding_description || ''
    });
    setExistingReceipts(animal?.funding_receipt_urls || []);
    setReceiptFiles([]);
    setIsManagingFund(true);
  };

  const handleRemoveExistingReceipt = (urlToRemove) => {
    setExistingReceipts((prev) => prev.filter((url) => url !== urlToRemove));
  };

  const handleSaveFund = async (e) => {
    e.preventDefault();
    const parsedGoal = parseFloat(fundForm.amount);
    if (!parsedGoal || parsedGoal <= 0 || !fundForm.description.trim()) {
      return alert("Please enter a valid funding goal greater than $0 and a description.");
    }
    
    setIsSubmittingFund(true);
    const uploadedUrls = [];
    
    for (const file of receiptFiles) {
      const fileExt = file.name.split('.').pop();
      const fileName = `receipt-${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('sighting-images').upload(fileName, file);
      if (!uploadError) {
        const { data } = supabase.storage.from('sighting-images').getPublicUrl(fileName);
        uploadedUrls.push(data.publicUrl);
      }
    }

    const allReceipts = [...existingReceipts, ...uploadedUrls];

    const updatePayload = {
      funding_goal: parsedGoal,
      funding_description: fundForm.description.trim(),
      funding_receipt_urls: allReceipts
    };

    const { error } = await supabase.from('animals').update(updatePayload).eq('id', id);

    if (!error) {
      setAnimal({ ...animal, ...updatePayload });
      setIsManagingFund(false);
      setReceiptFiles([]);
    } else {
      alert("Failed to save fund details.");
    }
    setIsSubmittingFund(false);
  };

  const handleSave = async () => {
    if (!session) return alert('You must be logged in to edit animal details.');
    const { error } = await supabase.from('animals').update({
      name: editForm.name, type: editForm.type, breed: editForm.breed, gender: editForm.gender,
      size: editForm.size, physical_traits: editForm.physical_traits, collar_info: editForm.collar_info, behavior: editForm.behavior
    }).eq('id', id);
    if (!error) { setAnimal({ ...animal, ...editForm }); setIsEditing(false); } else alert('Error saving details.');
  };

  const handleArchive = async () => {
    const confirmed = window.confirm(
      animal.is_archived
        ? "Unarchive this animal? It will appear on the main feed again."
        : "Archive this animal? It will be hidden from the main feed, while preserving its history and records."
    );
    if (!confirmed) return;
    setIsUpdating(true);
    const { error } = await supabase.from('animals').update({ is_archived: !animal.is_archived }).eq('id', id);
    if (!error) {
      setAnimal({ ...animal, is_archived: !animal.is_archived });
    } else {
      alert("Failed to update archive status.");
    }
    setIsUpdating(false);
  };

  const handleDelete = async () => {
    if (!session) return;
    setIsDeleting(true);

    // Guardrail: never hard-delete an animal that has donation records
    const { count: donationCount } = await supabase
      .from('donations')
      .select('id', { count: 'exact', head: true })
      .eq('animal_id', id);

    if ((donationCount && donationCount > 0) || Number(animal?.funds_raised || 0) > 0) {
      setIsDeleting(false);
      return alert(
        "This animal has donation history and cannot be permanently deleted. Please use Archive instead so financial and donor records remain intact."
      );
    }

    const confirmed = window.confirm(
      `Permanently delete ${animal.name || 'this animal'}? This cannot be undone and will remove its sightings and comments.`
    );
    if (!confirmed) {
      setIsDeleting(false);
      return;
    }

    const { error } = await supabase.from('animals').delete().eq('id', id);
    if (error) {
      alert(`Could not delete animal: ${error.message}`);
      setIsDeleting(false);
    } else {
      navigate('/');
    }
  };

  const handleStatusChange = async (e) => {
    const newStatus = e.target.value;
    if (!session) return;
    setIsUpdating(true);
    const updatePayload = animal.record_type === 'Lost'
      ? { status: newStatus }
      : { status: newStatus, handler_id: session.user.id, handler_email: session.user.email };
    const { error } = await supabase.from('animals').update(updatePayload).eq('id', id);
    if (!error) setAnimal({ ...animal, ...updatePayload });
    setIsUpdating(false);
  };

  const handleClaim = async () => {
    if (!session) return alert('Please log in to claim an animal.');
    setIsUpdating(true);
    const updatePayload = { handler_id: session.user.id, handler_email: session.user.email };
    const { error } = await supabase.from('animals').update(updatePayload).eq('id', id);
    if (!error) {
      setAnimal({ ...animal, ...updatePayload });
      fetchAnimalData({ user: session.user }); 
    }
    setIsUpdating(false);
  };

  const handleReleaseClaim = async () => {
    const confirmed = window.confirm(
      animal.record_type === 'Lost'
        ? "Release this claim? Use this if you are no longer holding this pet."
        : "Unassign yourself as handler?"
    );
    if (!confirmed) return;
    setIsUpdating(true);
    const { error } = await supabase
      .from('animals')
      .update({ handler_id: null, handler_email: null })
      .eq('id', id);
    if (!error) {
      setAnimal({ ...animal, handler_id: null, handler_email: null });
      setRescue(null);
    }
    setIsUpdating(false);
  };

  const handleTransfer = async () => {
    if (!transferEmail.trim()) return;
    setIsUpdating(true);
    const { error } = await supabase.from('animals').update({ handler_email: transferEmail, handler_id: null }).eq('id', id);
    if (!error) { setAnimal({ ...animal, handler_email: transferEmail, handler_id: null }); setIsTransferring(false); setTransferEmail(''); setRescue(null); }
    setIsUpdating(false);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!session) return alert('Please log in to send a message.');
    if (!animal?.handler_id) return alert('This person does not have an active account linked yet.');
    if (!messageForm.message.trim()) return;

    setIsSendingMessage(true);
    const { data, error } = await supabase
      .from('contact_messages')
      .insert([{
        animal_id: id,
        sender_id: session.user.id,
        recipient_id: animal.handler_id,
        message: messageForm.message.trim(),
        sender_contact: messageForm.sender_contact.trim() || null
      }])
      .select()
      .single();

    if (!error && data) {
      setContactMessages((prev) => [data, ...prev]);
      setMessageForm({ message: '', sender_contact: '' });
      setMessageSentSuccess(true);
      setTimeout(() => {
        setMessageSentSuccess(false);
        setIsMessagingHandler(false);
      }, 1400);
    } else {
      alert('Could not send message: ' + (error?.message || 'Unknown error'));
    }
    setIsSendingMessage(false);
  };

  const handleAbuseSubmit = async (e) => {
    e.preventDefault();
    if (!session) return alert('You must be logged in to file a report.');
    if (!abuseForm.agreed) return alert('You must agree to the terms to submit a report.');
    setIsSubmittingReport(true);
    const { error } = await supabase.from('abuse_reports').insert([{ animal_id: id, user_id: session.user.id, category: abuseForm.category, details: abuseForm.details, agreed_to_terms: abuseForm.agreed }]);
    if (!error) { setAbuseReportsCount(prev => prev + 1); setIsReportingAbuse(false); setAbuseForm({ category: 'Abuse/Neglect', details: '', agreed: false }); alert('Report submitted successfully.'); }
    setIsSubmittingReport(false);
  };

  if (loading) return <div className="p-4 text-center mt-10 font-bold text-slate-500">Loading profile...</div>;
  if (!animal) return <div className="p-4 text-center mt-10 font-bold text-slate-500">Animal not found.</div>;

  const displayName = animal.name || 'Unidentified Animal';
  const originalSighting = sightings.length > 0 ? sightings[sightings.length - 1] : null;
  const isOriginalPoster = Boolean(session?.user?.id && originalSighting?.user_id === session.user.id);
  const isCurrentHandler = Boolean(session?.user?.id && session.user.id === animal.handler_id);
  const isAnimalsRescueMember = Boolean(
    isVerifiedRescue && rescue?.id && userRescueId && rescue.id === userRescueId
  );
  const isUrgent = animal.record_type === 'Shelter Urgent';
  const isLost = animal.record_type === 'Lost';
  const isStolen = isLost && (animal.lost_sub_type === 'Stolen' || animal.status === 'Stolen');
  const canManageCareFund = (isCurrentHandler && isVerifiedRescue) || isAnimalsRescueMember;
  const canManageAnimal = isLost ? isOriginalPoster : (isCurrentHandler || isAnimalsRescueMember);
  const hasAssignedHandler = Boolean(animal.handler_id || animal.handler_email);

  const contactIsEmail = Boolean(animal.owner_contact && animal.owner_contact.includes('@'));
  const formattedReward = animal.reward_info
    ? (/^\d/.test(animal.reward_info.trim()) ? `$${animal.reward_info.trim()}` : animal.reward_info.trim())
    : null;
  
  const shelterDetails = isUrgent && originalSighting ? SHELTER_DIRECTORY.find(s => s.name === originalSighting.location) : null;

  const allImages = sightings.reduce((acc, sighting) => {
    if (sighting.image_urls && sighting.image_urls.length > 0) return [...acc, ...sighting.image_urls];
    else if (sighting.image_url) return [...acc, sighting.image_url];
    return acc;
  }, []);

  const fundsRaised = Number(animal.funds_raised || 0);
  const fundingGoal = Number(animal.funding_goal || 0);
  const percentFunded = fundingGoal > 0 ? Math.min(100, Math.round((fundsRaised / fundingGoal) * 100)) : 0;

  const detailsConfig = [
    { key: 'type', label: 'Species', inputType: 'select', options: ['Dog', 'Cat', 'Other'] },
    { key: 'breed', label: 'Breed / Guess', inputType: 'text' },
    { key: 'gender', label: 'Gender', inputType: 'select', options: ['Unknown', 'Male', 'Female'] },
    { key: 'size', label: 'Size', inputType: 'select', options: ['Unknown', 'XS', 'S', 'M', 'L', 'XL', 'XXL'] },
    { key: 'collar_info', label: 'Collar & Tags', inputType: 'text' },
    { key: 'behavior', label: 'Behavior / Temperament', inputType: 'text' },
    { key: 'physical_traits', label: 'Physical Traits & Scars', inputType: 'text' }
  ];

  const shareUrl = `${window.location.origin}/animal/${animal.id}`;
  const shareTitle = `${isUrgent ? 'URGENT: ' : isLost ? (isStolen ? 'STOLEN: ' : 'LOST: ') : ''}${displayName} - SoCalStrays`;
  const shareText = isUrgent 
    ? `Needs an exit from ${animal.location || 'the shelter'}. Check their profile on SoCalStrays.` 
    : isLost
    ? `${isStolen ? 'Stolen' : 'Lost'} pet last seen near ${animal.location || originalSighting?.location || 'Southern California'}. Please share to help bring them home!`
    : `Spotted near ${originalSighting?.location || 'Southern California'}. Track their rescue journey on SoCalStrays.`;

  return (
    <div className="pb-6 bg-socal-sand min-h-screen text-socal-ink">
      <div className="bg-white/95 backdrop-blur-sm p-3 border-b border-socal-sand-border sticky top-[64px] z-30 flex items-center gap-3 shadow-sm">
        <button onClick={() => navigate(-1)} className="p-2 bg-socal-sand rounded-full text-socal-ink hover:bg-socal-sand-border transition-colors"><ArrowLeft size={20} /></button>
        <h2 className="font-bold text-socal-ink text-lg flex-grow truncate">Animal Profile</h2>
        {!isEditing ? (
          <button onClick={() => setIsEditing(true)} className="p-2 text-socal-orange-dark hover:bg-socal-orange-light rounded-full transition-colors font-bold text-sm flex items-center gap-1"><Edit2 size={16} /> Edit</button>
        ) : (
          <div className="flex gap-1">
            {canManageAnimal && (
              <button onClick={handleArchive} title={animal.is_archived ? 'Unarchive' : 'Archive'} className="p-2 text-amber-600 hover:bg-amber-50 rounded-full transition-colors"><Archive size={20} /></button>
            )}
            <button onClick={() => { setIsEditing(false); setEditForm(animal); }} className="p-2 text-slate-500 hover:bg-socal-sand rounded-full transition-colors"><X size={20} /></button>
            <button onClick={handleSave} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-full transition-colors"><Check size={20} /></button>
          </div>
        )}
      </div>

      {allImages.length > 0 ? (
        <div className="bg-socal-ink relative">
          <div className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide h-[350px]">
            {allImages.map((url, i) => <img key={i} src={url} alt={`${displayName} - Photo ${i + 1}`} className="w-full h-full object-contain shrink-0 snap-center bg-socal-sand" />)}
          </div>
        </div>
      ) : (
        <div className="bg-socal-sand-border/40 h-48 flex flex-col items-center justify-center text-slate-400">
          <ImageIcon size={32} className="mb-2 opacity-50" />
          <p className="font-bold text-sm">No photos available</p>
        </div>
      )}

      <div className="p-4 space-y-4 max-w-md mx-auto">
        {animal.is_archived && (
          <div className="bg-amber-50 border border-amber-300 p-3 rounded-xl flex items-center justify-between gap-2 text-amber-900 text-sm shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <Archive size={18} className="text-amber-600 shrink-0" />
              <span className="font-medium">This post is <strong>archived</strong> and hidden from the public feed.</span>
            </div>
            {canManageAnimal && (
              <button
                type="button"
                onClick={handleArchive}
                disabled={isUpdating}
                className="text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg shrink-0 transition-colors"
              >
                Unarchive
              </button>
            )}
          </div>
        )}

        {canManageCareFund && (
          <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center gap-2 text-emerald-800 text-sm shadow-sm">
            <ShieldAlert size={18} className="text-emerald-600 shrink-0" />
            <span>You are managing this post as a <strong>Verified Rescue Partner</strong>.</span>
          </div>
        )}

        {/* --- MAIN HEADER INFO --- */}
        <div className="bg-white rounded-xl shadow-sm border border-socal-sand-border p-4">
          <div className="flex justify-between items-start mb-3">
            <div className="flex-grow pr-2">
              {isEditing ? (
                <input type="text" value={editForm.name || ''} onChange={(e) => setEditForm({...editForm, name: e.target.value})} placeholder="Name (e.g. Buddy)" className="w-full text-2xl font-black text-socal-ink border-b border-socal-sand-border outline-none focus:border-socal-orange mb-3 bg-socal-sand/60 p-1 rounded" />
              ) : <h1 className="text-2xl font-black text-socal-ink mb-3">{displayName}</h1>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ShareButton 
                url={shareUrl} 
                title={shareTitle} 
                text={shareText} 
                className="p-2 bg-socal-sand text-socal-ink hover:bg-socal-sand-border rounded-full transition-colors" 
                variant="ghost" 
              />
              <FollowButton animalId={animal.id} session={session} />
            </div>
          </div>
          <div className="flex items-center">
            {session ? (
              <div className="relative inline-block">
                <select value={animal.status} onChange={handleStatusChange} disabled={isUpdating} className="appearance-none bg-socal-orange-light text-socal-orange-dark font-bold rounded-full pl-3 pr-8 py-1 text-sm outline-none border border-socal-orange/30 cursor-pointer shadow-sm">
                  {STATUS_OPTIONS.map(status => <option key={status} value={status}>{status}</option>)}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-socal-orange-dark"><svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/></svg></div>
              </div>
            ) : <span className="inline-block mt-2 px-3 py-1 bg-socal-orange-light text-socal-orange-dark font-bold rounded-full text-sm shadow-sm border border-socal-orange/30">{animal.status}</span>}
          </div>
        </div>

        {/* --- LOST / STOLEN PET ALERT CARD --- */}
        {isLost && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl overflow-hidden shadow-sm">
            <div className={`px-4 py-2.5 text-white flex items-center justify-between ${
              isStolen
                ? 'bg-gradient-to-r from-rose-700 via-amber-600 to-rose-700'
                : 'bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500'
            }`}>
              <h3 className="font-extrabold text-xs uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle size={14} strokeWidth={2.5} />
                {isStolen ? 'Stolen Pet Alert' : 'Lost Pet Alert'}
              </h3>
              {animal.is_flyer_post && (
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-black/25 px-2.5 py-0.5 rounded-full">
                  Street Flyer
                </span>
              )}
            </div>

            <div className="p-4 space-y-3 text-sm">
              {animal.is_flyer_post && (
                <p className="text-xs font-medium text-amber-900 bg-white/80 border border-amber-200 rounded-lg p-2.5">
                  Shared from a community street flyer. If you spot this pet, please reach out directly using the contact info below.
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-amber-800/80 text-[10px] font-extrabold uppercase tracking-wider block mb-0.5">
                    Last Seen
                  </span>
                  <span className="font-bold text-socal-ink flex items-center gap-1 text-xs">
                    <Clock size={13} className="text-amber-600 shrink-0" />
                    {animal.last_seen_at
                      ? new Date(animal.last_seen_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
                      : (animal.location || 'See notes')}
                  </span>
                </div>

                {formattedReward && (
                  <div>
                    <span className="text-amber-800/80 text-[10px] font-extrabold uppercase tracking-wider block mb-0.5">
                      Reward
                    </span>
                    <span className="font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1 text-xs">
                      <Award size={12} /> {formattedReward}
                    </span>
                  </div>
                )}
              </div>

              {animal.owner_contact && (
                <div className="pt-2 border-t border-amber-200/80">
                  <span className="text-amber-800/80 text-[10px] font-extrabold uppercase tracking-wider block mb-1.5">
                    {animal.is_flyer_post ? 'Flyer Contact' : 'Owner Contact'}
                  </span>
                  <a
                    href={contactIsEmail ? `mailto:${animal.owner_contact}` : `tel:${animal.owner_contact.replace(/[^+\d]/g, '')}`}
                    className="w-full bg-amber-600 hover:bg-amber-700 text-white font-extrabold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-sm shadow-sm transition-colors"
                  >
                    {contactIsEmail ? <Mail size={16} /> : <Phone size={16} />}
                    {animal.owner_contact}
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* --- HANDLER & RESCUE DETAILS --- */}
        {rescue && (
          <Link to={`/rescue/${rescue.id}`} className="block bg-socal-plum-light rounded-2xl p-4 border border-socal-plum/20 shadow-sm hover:bg-socal-plum/15 transition-colors group">
            <p className="text-[10px] font-bold text-socal-plum uppercase tracking-wider mb-2 flex items-center gap-1">
              <ShieldCheck size={12}/> Handled By
            </p>
            <div className="flex items-center gap-3">
              {rescue.avatar_url ? (
                <img src={rescue.avatar_url} className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm" alt={rescue.name} />
              ) : (
                <div className="w-10 h-10 rounded-full bg-white border border-socal-plum/20 flex items-center justify-center shadow-sm">
                  <ShieldCheck size={20} className="text-socal-plum" />
                </div>
              )}
              <div>
                <p className="font-bold text-socal-ink group-hover:text-socal-plum transition-colors">{rescue.name}</p>
                {rescue.is_verified && <p className="text-xs text-socal-plum font-medium">Verified 501(c)(3) Rescue</p>}
              </div>
            </div>
          </Link>
        )}

        {/* --- PLACEMENT CTAs (Public) --- */}
        {!isCurrentHandler && !isLost && (animal.available_for_foster || animal.available_for_adoption) && (
          <div className="bg-white border border-socal-sand-border rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="font-bold text-socal-ink text-sm mb-2 border-b border-socal-sand-border/70 pb-2">Placement Opportunities</h3>
            {animal.available_for_foster && (
              <Link to={`/foster-application?animal=${encodeURIComponent(animal.name || id)}`} className="w-full bg-socal-orange-light border border-socal-orange/30 text-socal-orange-dark hover:bg-socal-orange hover:text-white transition-colors font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-sm">
                <Heart size={18} /> Apply to Foster
              </Link>
            )}
            {animal.available_for_adoption && (
              <button onClick={() => alert("Adoption flow goes here")} className="w-full bg-socal-plum-light border border-socal-plum/25 text-socal-plum hover:bg-socal-plum hover:text-white transition-colors font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-sm">
                <Home size={18} /> Apply to Adopt
              </button>
            )}
          </div>
        )}

        {/* --- CARE FUND PUBLIC DISPLAY & DONATION PANEL --- */}
        {(fundingGoal > 0 || fundsRaised > 0 || rescue?.is_verified || canManageCareFund) && (
          <div className="bg-white rounded-xl shadow-sm border border-emerald-200/80 p-4">
            <div className="flex justify-between items-start gap-2 mb-3">
              <div>
                <h3 className="font-black text-socal-ink tracking-tight flex items-center gap-1.5">
                  <Heart size={16} className="text-emerald-500 fill-emerald-500" /> Care Fund
                </h3>
                {(fundingGoal > 0 || fundsRaised > 0) && (
                  <p className="text-xs font-medium text-slate-500 mt-1">
                    <span className="text-emerald-700 font-bold">${fundsRaised.toFixed(2)}</span>{' '}
                    {fundingGoal > 0 ? `raised of $${fundingGoal.toLocaleString()}` : 'raised so far'}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {fundingGoal > 0 && (
                  <span className="text-sm font-black text-emerald-600">{percentFunded}%</span>
                )}
                {canManageCareFund && (
                  <button
                    type="button"
                    onClick={openManageFundModal}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                      fundingGoal > 0
                        ? 'bg-socal-sand text-socal-ink border border-socal-sand-border hover:bg-socal-sand-border/60'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                    }`}
                  >
                    {fundingGoal > 0 ? (
                      <>
                        <Edit2 size={13} /> Edit Care Fund
                      </>
                    ) : (
                      <>
                        <PlusCircle size={13} /> Set Up Care Fund
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {canManageCareFund && fundingGoal === 0 && (
              <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-xl p-3 mb-4 text-xs text-emerald-900">
                Set a funding goal, explain what the funds cover, and attach vet estimates or receipts to build donor trust.
              </div>
            )}

            {fundingGoal > 0 && (
              <div className="w-full bg-socal-sand rounded-full h-3 mb-4 overflow-hidden border border-socal-sand-border">
                <div className="bg-emerald-500 h-3 rounded-full transition-all" style={{ width: `${percentFunded}%` }}></div>
              </div>
            )}

            {animal.funding_description && (
              <div className="bg-socal-sand/70 p-3 rounded-lg border border-socal-sand-border mb-4">
                <p className="text-sm text-socal-ink whitespace-pre-wrap">{animal.funding_description}</p>
              </div>
            )}

            {animal.funding_receipt_urls?.length > 0 && (
              <div className="mb-4">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1"><FileText size={14} /> Supporting Documents</p>
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {animal.funding_receipt_urls.map((url, i) => (
                    <a key={i} href={url} target="_blank" rel="noreferrer" className="shrink-0 border border-socal-sand-border rounded-lg hover:border-emerald-500 overflow-hidden">
                      <img src={url} className="h-20 w-20 object-cover" alt={`Receipt ${i + 1}`} />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {rescue?.is_verified && (
              <div className={fundingGoal > 0 || fundsRaised > 0 || canManageCareFund ? 'mt-4' : ''}>
                <DonationPanel
                  donationType="animal"
                  animal={animal}
                  animalName={displayName}
                  rescue={rescue}
                  session={session}
                  onSuccess={scheduleFundsRefresh}
                />
              </div>
            )}
          </div>
        )}

        {/* --- URGENT SHELTER INFO --- */}
        {isUrgent && (
          <div className="bg-socal-urgent-light border border-red-300 rounded-2xl overflow-hidden shadow-sm">
            <div className="bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#B91C1C] px-4 py-2.5 text-white flex items-center justify-between">
              <h3 className="font-extrabold text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <AlertTriangle size={14} strokeWidth={2.5} /> At Risk • Urgent Shelter Case
              </h3>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-socal-urgent-dark/80 text-[10px] font-extrabold uppercase tracking-wider block mb-1">Shelter ID</span>
                <span className="font-mono font-bold text-socal-ink bg-white border border-red-200 px-2.5 py-1 rounded-lg inline-block shadow-sm">
                  {animal.shelter_id || 'Unknown'}
                </span>
              </div>
              <div>
                <span className="text-socal-urgent-dark/80 text-[10px] font-extrabold uppercase tracking-wider block mb-1">Deadline</span>
                <span className="font-extrabold text-socal-urgent flex items-center gap-1.5 mt-1">
                  <Clock size={15} />
                  {animal.urgent_deadline ? new Date(animal.urgent_deadline).toLocaleDateString() : 'Unknown'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* --- POST / PLACEMENT CONTROLS --- */}
        {canManageAnimal && (
          <div className="bg-socal-ink rounded-2xl p-5 shadow-sm text-white mt-6">
            <h3 className="font-bold flex items-center gap-2 border-b border-white/15 pb-3 mb-4 text-sm">
              <Settings size={16} className="text-socal-orange" /> {isLost ? 'Manage Your Post' : 'Placement & Record Controls'}
            </h3>
            <div className="space-y-4">
              {!isLost && (
                <>
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="block text-sm font-bold">Available for Foster</span>
                      <span className="block text-xs text-slate-300">Enable foster application button</span>
                    </div>
                    <div className={`w-12 h-6 rounded-full transition-colors relative ${animal.available_for_foster ? 'bg-socal-orange' : 'bg-white/20'}`}>
                      <input type="checkbox" className="hidden" checked={animal.available_for_foster} onChange={() => handleToggle('available_for_foster', animal.available_for_foster)} />
                      <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${animal.available_for_foster ? 'translate-x-7' : 'translate-x-1'}`}></div>
                    </div>
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="block text-sm font-bold">Available for Adoption</span>
                      <span className="block text-xs text-slate-300">Enable adoption application button</span>
                    </div>
                    <div className={`w-12 h-6 rounded-full transition-colors relative ${animal.available_for_adoption ? 'bg-socal-plum' : 'bg-white/20'}`}>
                      <input type="checkbox" className="hidden" checked={animal.available_for_adoption} onChange={() => handleToggle('available_for_adoption', animal.available_for_adoption)} />
                      <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${animal.available_for_adoption ? 'translate-x-7' : 'translate-x-1'}`}></div>
                    </div>
                  </label>
                </>
              )}

              <div className={`${!isLost ? 'border-t border-white/15 pt-4 ' : ''}grid grid-cols-2 gap-2.5`}>
                <button
                  type="button"
                  onClick={handleArchive}
                  disabled={isUpdating || isDeleting}
                  className="bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Archive size={14} className="text-amber-300" />
                  {animal.is_archived ? 'Unarchive' : 'Archive'}
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isUpdating || isDeleting}
                  className="bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-rose-200 font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Trash2 size={14} className="text-rose-300" />
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- FOSTER MATCH PANEL --- */}
        {isCurrentHandler && isVerifiedRescue && !isLost && animal.available_for_foster && (
          <div className="bg-socal-orange-light rounded-2xl p-5 shadow-sm border border-socal-orange/30 mt-4">
            <h3 className="font-bold text-socal-ink flex items-center gap-2 mb-3 text-sm">
              <Heart size={16} className="text-socal-orange-dark" /> Suggested SoCal Foster Matches
            </h3>
            {suggestedFosters.length === 0 ? (
              <p className="text-xs text-socal-ink/70">No available fosters found nearby at this time.</p>
            ) : (
              <div className="space-y-3">
                {suggestedFosters.map(foster => (
                  <div key={foster.id} className="bg-white p-3 rounded-xl border border-socal-orange/20 flex items-center justify-between shadow-sm">
                    <div>
                      <p className="font-bold text-socal-ink text-sm">{foster.name}</p>
                      <p className="text-[10px] font-bold text-emerald-700 flex items-center gap-1 mt-0.5 uppercase tracking-wider">
                        <Activity size={12}/> Ready to Foster
                      </p>
                    </div>
                    <Link to={`/directory/${foster.id}`} className="text-xs font-bold text-white bg-socal-plum hover:bg-socal-plum-dark px-3 py-1.5 rounded-lg transition-colors">
                      Review
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* --- HANDLER / FINDER CLAIM CARD (PRIVATE MESSAGING, NO PUBLIC EMAIL) --- */}
        <div className="bg-white rounded-xl shadow-sm border border-socal-sand-border p-4 mt-6">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
            {isLost
              ? hasAssignedHandler
                ? 'Currently Safe With'
                : 'Found / Holding This Pet?'
              : 'Current Handler'}
          </p>
          {hasAssignedHandler ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm text-socal-ink min-w-0">
                  <UserCheck size={16} className="text-emerald-600 shrink-0" />
                  <span className="font-semibold text-socal-ink">
                    {isCurrentHandler
                      ? (isLost ? 'You are currently holding this pet' : 'You are the current handler')
                      : (isLost ? 'Safe with a community member' : 'Assigned to a community handler')}
                  </span>
                </div>
                {isCurrentHandler && !isTransferring && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setIsTransferring(true)}
                      className="flex items-center gap-1 text-xs font-bold text-socal-plum hover:text-socal-plum-dark bg-socal-plum-light px-2.5 py-1 rounded-md"
                    >
                      <ArrowRightLeft size={12} /> Transfer
                    </button>
                    <button
                      onClick={handleReleaseClaim}
                      disabled={isUpdating}
                      className="text-xs font-bold text-slate-500 hover:text-rose-600 bg-socal-sand px-2.5 py-1 rounded-md transition-colors"
                    >
                      Release
                    </button>
                  </div>
                )}
              </div>

              {isTransferring && (
                <div className="flex gap-2">
                  <input type="email" value={transferEmail} onChange={(e) => setTransferEmail(e.target.value)} placeholder={isLost ? "New holder's email..." : "New handler's email..."} className="flex-1 border border-socal-sand-border bg-socal-sand/50 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-socal-orange" />
                  <button onClick={handleTransfer} disabled={isUpdating} className="bg-socal-orange hover:bg-socal-orange-dark text-white px-3 py-2 rounded-lg text-sm font-bold">Save</button>
                  <button onClick={() => setIsTransferring(false)} className="bg-socal-sand text-slate-600 px-3 py-2 rounded-lg text-sm font-bold">Cancel</button>
                </div>
              )}

              {/* Public visitor CTA to message the holder privately */}
              {!isCurrentHandler && session && animal.handler_id && (
                <button
                  type="button"
                  onClick={() => setIsMessagingHandler(true)}
                  className="w-full flex items-center justify-center gap-2 text-sm font-bold text-white bg-socal-ink hover:bg-socal-plum transition-colors px-3 py-2.5 rounded-xl shadow-sm"
                >
                  <MessageSquare size={16} /> Message to Swap Contact Info
                </button>
              )}

              {/* Private Messages Inbox / Thread (only visible to sender or holder via RLS) */}
              {contactMessages.length > 0 && (
                <div className="border-t border-socal-sand-border/80 pt-3 space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    {isCurrentHandler ? `Incoming Messages (${contactMessages.length})` : 'Your Sent Messages'}
                  </p>
                  {contactMessages.map((msg) => (
                    <div key={msg.id} className="bg-socal-sand/60 border border-socal-sand-border rounded-xl p-3 text-xs space-y-1">
                      <p className="text-socal-ink font-medium whitespace-pre-wrap">{msg.message}</p>
                      {msg.sender_contact && (
                        <p className="text-socal-orange-dark font-bold">
                          Contact shared: {msg.sender_contact}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400">
                        {new Date(msg.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : session ? (
            <div className="space-y-2">
              {isLost && (
                <p className="text-xs text-slate-500">
                  Have this pet safe and waiting for the owner to pick them up? Claim here so the owner can message you privately.
                </p>
              )}
              <button
                onClick={handleClaim}
                disabled={isUpdating}
                className="flex items-center justify-center gap-2 text-sm font-bold text-socal-orange-dark bg-socal-orange-light hover:bg-socal-orange hover:text-white transition-colors px-3 py-2.5 rounded-lg w-full border border-socal-orange/30"
              >
                <Hand size={16} /> {isLost ? 'I Found & Secured This Pet' : 'Claim as Handler'}
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-500 italic">
              {isLost ? 'No one has reported holding this pet yet.' : 'No handler assigned yet.'}
            </p>
          )}
        </div>

        {/* --- ABUSE TRIGGER --- */}
        <div className={`rounded-xl shadow-sm border p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${abuseReportsCount > 0 ? 'bg-rose-50 border-rose-200' : 'bg-white border-socal-sand-border'}`}>
          <div>
            <h3 className={`font-bold flex items-center gap-1.5 ${abuseReportsCount > 0 ? 'text-rose-800' : 'text-socal-ink'}`}><ShieldAlert size={18} className={abuseReportsCount > 0 ? 'text-rose-600' : 'text-slate-400'} /> Suspicious Activity</h3>
            <p className={`text-xs mt-1 ${abuseReportsCount > 0 ? 'text-rose-700' : 'text-slate-500'}`}>Reported <strong>{abuseReportsCount}</strong> time(s) for suspected abuse.</p>
          </div>
          <button onClick={() => setIsReportingAbuse(true)} className="bg-white border border-socal-sand-border hover:bg-socal-sand text-socal-ink font-bold py-1.5 px-4 rounded-lg text-sm shrink-0 transition-colors">Report Issue</button>
        </div>

        {/* --- IDENTITY DETAILS --- */}
        <div className="bg-white rounded-xl shadow-sm border border-socal-sand-border p-4">
          <h3 className="font-bold text-socal-ink mb-4 pb-2 border-b border-socal-sand-border/70">Identifying Details</h3>
          <div className="grid grid-cols-2 gap-4">
            {detailsConfig.map(({ key, label, inputType, options }) => (
              <div key={key} className={['physical_traits', 'behavior', 'collar_info'].includes(key) ? 'col-span-2' : 'col-span-1'}>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{label}</label>
                {isEditing ? (
                  inputType === 'select' ? (
                    <select value={editForm[key] || options[0]} onChange={(e) => setEditForm({...editForm, [key]: e.target.value})} className="w-full bg-socal-sand/60 border border-socal-sand-border p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-socal-orange">{options.map(opt => <option key={opt} value={opt}>{opt}</option>)}</select>
                  ) : <input type="text" value={editForm[key] || ''} onChange={(e) => setEditForm({...editForm, [key]: e.target.value})} className="w-full bg-socal-sand/60 border border-socal-sand-border p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-socal-orange" />
                ) : <p className="text-sm text-socal-ink font-medium">{animal[key] || <span className="text-slate-400 italic">Not specified</span>}</p>}
              </div>
            ))}
          </div>
        </div>

        <CommentSection animalId={animal.id} />
      </div>

      {/* --- MODALS --- */}
      {isMessagingHandler && (
        <div className="fixed inset-0 bg-socal-ink/60 backdrop-blur-sm z-50 flex justify-center items-end max-w-md mx-auto">
          <div className="bg-white w-full rounded-t-2xl p-5 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-black text-socal-ink flex items-center gap-2">
                <MessageSquare size={20} className="text-socal-orange" />
                Swap Contact Info
              </h2>
              <button onClick={() => setIsMessagingHandler(false)} className="bg-socal-sand p-2 rounded-full hover:bg-socal-sand-border"><X size={20} /></button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Your message is private—only the person holding this pet can see it. Include your phone number or email if you&apos;d like them to reach out directly.
            </p>
            <form onSubmit={handleSendMessage} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Your Message *</label>
                <textarea
                  required
                  value={messageForm.message}
                  onChange={(e) => setMessageForm({ ...messageForm, message: e.target.value })}
                  placeholder="Hi, I believe this is my pet / I'm with a local rescue and can help coordinate pickup..."
                  className="w-full border border-socal-sand-border bg-socal-sand/40 p-3 rounded-xl h-24 outline-none resize-none focus:ring-2 focus:ring-socal-orange text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Your Phone or Email (Optional)</label>
                <input
                  type="text"
                  value={messageForm.sender_contact}
                  onChange={(e) => setMessageForm({ ...messageForm, sender_contact: e.target.value })}
                  placeholder="(310) 555-0199 or name@email.com"
                  className="w-full border border-socal-sand-border bg-socal-sand/40 p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-socal-orange"
                />
              </div>
              <button
                type="submit"
                disabled={isSendingMessage || messageSentSuccess}
                className="w-full bg-socal-ink hover:bg-socal-plum disabled:opacity-60 text-white font-bold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                {messageSentSuccess ? (
                  <><Check size={18} /> Message Sent!</>
                ) : isSendingMessage ? (
                  'Sending...'
                ) : (
                  <><Send size={16} /> Send Private Message</>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {isManagingFund && (
        <div className="fixed inset-0 bg-socal-ink/60 backdrop-blur-sm z-50 flex justify-center items-end max-w-md mx-auto">
          <div className="bg-white w-full rounded-t-2xl p-5 shadow-2xl h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-black text-socal-ink flex items-center gap-2">
                <Heart className="text-emerald-600 fill-emerald-600" size={20} />
                {fundingGoal > 0 ? 'Manage Care Fund' : 'Set Up Care Fund'}
              </h2>
              <button onClick={() => {setIsManagingFund(false); setReceiptFiles([]);}} className="bg-socal-sand p-2 rounded-full hover:bg-socal-sand-border"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveFund} className="space-y-5">
              <div>
                <label className="block text-sm font-bold text-socal-ink mb-1.5">Funding Goal ($)</label>
                <div className="relative">
                  <span className="absolute left-3 top-3 text-slate-400 font-bold">$</span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    placeholder="e.g. 500"
                    value={fundForm.amount}
                    onChange={(e) => setFundForm({...fundForm, amount: e.target.value})}
                    className="w-full border border-socal-sand-border bg-socal-sand/40 p-3 pl-8 rounded-lg outline-none focus:ring-2 focus:ring-socal-orange font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-socal-ink mb-1.5">What will these funds cover?</label>
                <textarea
                  required
                  placeholder="Share vet estimates, surgery details, medications, or boarding needs so donors know where every dollar goes..."
                  value={fundForm.description}
                  onChange={(e) => setFundForm({...fundForm, description: e.target.value})}
                  className="w-full border border-socal-sand-border bg-socal-sand/40 p-3 rounded-lg h-32 outline-none resize-none focus:ring-2 focus:ring-socal-orange text-sm"
                ></textarea>
              </div>

              {existingReceipts.length > 0 && (
                <div>
                  <label className="block text-sm font-bold text-socal-ink mb-2">Current Documents</label>
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {existingReceipts.map((url, i) => (
                      <div key={url} className="relative shrink-0">
                        <img src={url} alt={`Receipt ${i + 1}`} className="h-20 w-20 object-cover rounded-lg border border-socal-sand-border" />
                        <button
                          type="button"
                          onClick={() => handleRemoveExistingReceipt(url)}
                          title="Remove document"
                          className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white rounded-full p-1 shadow-sm hover:bg-rose-700"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-socal-ink mb-1.5">Attach Receipts or Vet Estimates</label>
                <label className="border-2 border-dashed border-emerald-300 bg-emerald-50 hover:bg-emerald-100/70 transition-colors rounded-xl p-6 flex flex-col items-center gap-1.5 cursor-pointer text-emerald-700">
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setReceiptFiles(Array.from(e.target.files))} />
                  <Upload size={24} />
                  <span className="text-sm font-bold text-center">
                    {receiptFiles.length > 0 ? `${receiptFiles.length} new file(s) selected` : "Upload photos of estimates or invoices"}
                  </span>
                </label>
              </div>
              <button type="submit" disabled={isSubmittingFund} className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold py-3.5 rounded-xl transition-colors">
                {isSubmittingFund ? 'Saving...' : fundingGoal > 0 ? 'Save Care Fund Changes' : 'Publish Care Fund'}
              </button>
            </form>
          </div>
        </div>
      )}

      {isReportingAbuse && (
        <div className="fixed inset-0 bg-socal-ink/60 backdrop-blur-sm z-50 flex justify-center items-end max-w-md mx-auto">
          <div className="bg-white w-full rounded-t-2xl p-5 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-black text-rose-600 flex items-center gap-2"><ShieldAlert /> Report Issue</h2>
              <button onClick={() => setIsReportingAbuse(false)} className="bg-socal-sand p-2 rounded-full hover:bg-socal-sand-border"><X size={20} /></button>
            </div>
            <form onSubmit={handleAbuseSubmit} className="space-y-4">
              <select value={abuseForm.category} onChange={e => setAbuseForm({...abuseForm, category: e.target.value})} className="w-full border border-socal-sand-border bg-socal-sand/40 p-3 rounded-lg outline-none focus:ring-2 focus:ring-rose-500">
                <option>Abuse/Neglect</option>
                <option>Illegal Breeding</option>
                <option>Dog Fighting</option>
              </select>
              <textarea value={abuseForm.details} onChange={e => setAbuseForm({...abuseForm, details: e.target.value})} required placeholder="Provide specific details..." className="w-full border border-socal-sand-border bg-socal-sand/40 p-3 rounded-lg h-24 outline-none resize-none focus:ring-2 focus:ring-rose-500"></textarea>
              <label className="flex items-center gap-2 text-sm text-socal-ink">
                <input type="checkbox" checked={abuseForm.agreed} onChange={e => setAbuseForm({...abuseForm, agreed: e.target.checked})} required className="accent-rose-600" /> I confirm this is accurate.
              </label>
              <button type="submit" disabled={isSubmittingReport} className="w-full bg-rose-600 text-white font-bold py-3.5 rounded-xl hover:bg-rose-700 transition-colors">{isSubmittingReport ? 'Submitting...' : 'Submit Report'}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}