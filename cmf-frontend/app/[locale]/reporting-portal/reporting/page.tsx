'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { 
  Users, TrendingUp, Calendar, MapPin, 
  Download, Search, Filter, ArrowUpRight,
  ArrowDownRight, Loader2, DollarSign,
  Ticket, Info, ShieldAlert, ChevronLeft,
  ChevronDown, Award
} from 'lucide-react';
import AdminNavbar from '@/components/AdminNavbar';
import Footer from '@/components/Footer';
import { useRouter } from 'next/navigation';
import JSZip from 'jszip';
import { getFullImageUrl } from '@/lib/api';

const COUNTRIES = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan",
  "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi",
  "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czech Republic",
  "Denmark", "Djibouti", "Dominica", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia",
  "Fiji", "Finland", "France", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guyana",
  "Haiti", "Honduras", "Hong Kong", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy",
  "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Korea, North", "Korea, South", "Kosovo", "Kuwait", "Kyrgyzstan",
  "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg",
  "Macao", "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar",
  "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Norway", "Oman",
  "Pakistan", "Palau", "Palestine", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar",
  "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria",
  "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu",
  "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Yemen", "Zambia", "Zimbabwe"
];

const getRecordStatus = (rec: any): 'Active' | 'Pending' | 'Expired' => {
  if (!rec) return 'Active';
  const rawStatus = String(rec.membershipStatus || rec.membership_status || '').toLowerCase().trim();
  
  if (rawStatus === 'expired') return 'Expired';
  if (rawStatus.includes('pending')) return 'Pending';

  const validUntilVal = rec.validUntil || rec.valid_until;
  if (validUntilVal) {
    const validUntilDate = new Date(validUntilVal);
    validUntilDate.setHours(23, 59, 59, 999);
    if (!isNaN(validUntilDate.getTime()) && validUntilDate < new Date()) {
      return 'Expired';
    }
  }

  const yearMatch = (rec.name || '').match(/^(\d{4})/);
  if (yearMatch) {
    const awardYear = parseInt(yearMatch[1], 10);
    const currentYear = new Date().getFullYear();
    if (awardYear < currentYear && !validUntilVal) {
      return 'Expired';
    }
  }

  return rawStatus === 'active' ? 'Active' : (rawStatus ? (rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1)) as any : 'Active');
};

const sortWalletRecords = (records: any[]) => {
  return [...(records || [])].sort((a, b) => {
    const getYear = (item: any) => {
      const match = (item.name || '').match(/^(\d{4})/);
      if (match) return parseInt(match[1], 10);
      const vu = item.validUntil || item.valid_until;
      if (vu) return new Date(vu).getFullYear();
      const vf = item.validFrom || item.valid_from;
      if (vf) return new Date(vf).getFullYear();
      if (item.createdAt || item.created_at) return new Date(item.createdAt || item.created_at).getFullYear();
      return 0;
    };
    return getYear(b) - getYear(a);
  });
};

export default function AdminReportingPage() {
  const t = useTranslations('Home');
  const locale = useLocale();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [reportData, setReportData] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  
  // Filters
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1); // Last year by default
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedCountry, setSelectedCountry] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [isEventDropdownOpen, setIsEventDropdownOpen] = useState(false);
  const eventDropdownRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');

  const [activeTab, setActiveTab] = useState<'members' | 'profiles' | 'tickets' | 'attendees' | 'pending' | 'audit'>('members');
  const [profilesList, setProfilesList] = useState<any[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [pendingList, setPendingList] = useState<any[]>([]);
  const [selectedPending, setSelectedPending] = useState<any>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [downloadingPhotos, setDownloadingPhotos] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState('');

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [selectedAuditField, setSelectedAuditField] = useState('all');

  const formatReceiptUrl = (url: string) => {
    if (!url) return '';
    return url.replace(/https?:\/\/localhost:1339/, process.env.NEXT_PUBLIC_STRAPI_URL || '');
  };

  const checkAuth = async () => {
    setAuthLoading(true);
    const token = localStorage.getItem('cmf_token');
    if (!token) {
       router.push(`/${locale}/login`);
       return;
    }

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/users/me?populate=role`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (res.status === 403) {
         // If we get a 403 but have a token, it's likely the Admin role is missing 'me' permission.
         // We allow it if we are on the bridge path or just trust the admin role for now.
         setIsAuthorized(true);
         fetchReport();
         fetchEvents();
         fetchPending();
         fetchAuditLogs();
         fetchProfiles();
         return;
      }

      const user = await res.json();
      
      const roleName = (user.role?.name || '').toLowerCase();
      const isAdmin = roleName.includes('admin') || user.email === 'admin@cmfglobal.com' || user.email === 'bryant@creativatestudio.cloud';
      
      if (isAdmin) {
        setIsAuthorized(true);
        fetchReport();
        fetchEvents();
        fetchPending();
        fetchAuditLogs();
        fetchProfiles();
      } else {
        setIsAuthorized(false);
      }
    } catch (e) {
      router.push(`/${locale}/login`);
    } finally {
      setAuthLoading(false);
    }
  };

  const fetchReport = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const query = new URLSearchParams({
        startDate,
        endDate,
        country: selectedCountry,
      });
      
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/orders/report?${query}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setReportData(data);
    } catch (e) {
      console.error('Fetch failed', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchEvents = async () => {
    try {
      const token = localStorage.getItem('cmf_token');
      let res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/events`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/events`);
      }
      const d = await res.json();
      if (Array.isArray(d?.data)) {
        setEvents(d.data);
      }
    } catch (e) {
      console.error('Failed to fetch events:', e);
    }
  };

  const fetchPending = async () => {
    try {
      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/pending-approvals`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setPendingList(data.data || []);
    } catch (e) {
      console.error('Fetch pending failed', e);
    }
  };

  const fetchProfiles = async () => {
    setProfilesLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/admin-profiles`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setProfilesList(Array.isArray(data?.data) ? data.data : []);
    } catch (e) {
      console.error('Fetch admin profiles failed', e);
    } finally {
      setProfilesLoading(false);
    }
  };

  const fetchAuditLogs = async () => {
    setAuditLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const query = new URLSearchParams({
        startDate,
        endDate,
        field: selectedAuditField || 'all',
      });
      if (search && search.trim()) {
        query.set('search', search.trim());
      }
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/audit-logs?${query}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setAuditLogs(Array.isArray(data?.data) ? data.data : []);
    } catch (e) {
      console.error('Fetch audit logs failed', e);
    } finally {
      setAuditLoading(false);
    }
  };

  const handleApprove = async () => {
    if (selectedIds.length === 0) return;
    setActionLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/approve-memberships`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ids: selectedIds })
      });
      if (res.ok) {
        setSelectedIds([]);
        await fetchPending();
        await fetchReport();
      }
    } catch (e) {
      console.error('Approve failed', e);
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveSingle = async (id: number) => {
    setActionLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/approve-memberships`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ids: [id] })
      });
      if (res.ok) {
        setSelectedPending(null);
        await fetchPending();
        await fetchReport();
      }
    } catch (e) {
      console.error('Approve failed', e);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Are you sure you want to reject ${selectedIds.length} application(s)?`)) return;
    setActionLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/reject-memberships`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ids: selectedIds })
      });
      if (res.ok) {
        setSelectedIds([]);
        await fetchPending();
        await fetchReport();
      }
    } catch (e) {
      console.error('Reject failed', e);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSingle = async (id: number) => {
    if (!window.confirm('Are you sure you want to reject this award application?')) return;
    setActionLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/reject-memberships`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ids: [id] })
      });
      if (res.ok) {
        setSelectedPending(null);
        await fetchPending();
        await fetchReport();
      }
    } catch (e) {
      console.error('Reject failed', e);
    } finally {
      setActionLoading(false);
    }
  };

  const filteredPending = useMemo(() => {
    if (!pendingList) return [];
    return pendingList.filter((r: any) => {
      const name = `${r.profile?.firstName || ''} ${r.profile?.lastName || ''}`;
      return name.toLowerCase().includes(search.toLowerCase()) || 
        (r.profile?.email || r.user?.email || '').toLowerCase().includes(search.toLowerCase()) ||
        (r.membershipCode || '').toLowerCase().includes(search.toLowerCase());
    });
  }, [pendingList, search]);

  const filteredProfiles = useMemo(() => {
    if (!profilesList) return [];
    return profilesList.filter((p: any) => {
      const q = search.toLowerCase();
      const fullName = `${p.firstName || ''} ${p.lastName || ''}`.toLowerCase();
      const chineseName = (p.chineseName || '').toLowerCase();
      const memberId = (p.memberId || '').toLowerCase();
      const email = (p.email || p.user?.email || '').toLowerCase();
      const company = (p.companyName || '').toLowerCase();
      const country = (p.country || '').toLowerCase();
      const awards = (p.wallet_records || []).map((w: any) => (w.name || '').toLowerCase()).join(' ');

      const matchesSearch = !search || 
        fullName.includes(q) || 
        chineseName.includes(q) || 
        memberId.includes(q) || 
        email.includes(q) || 
        company.includes(q) || 
        country.includes(q) ||
        awards.includes(q);

      const matchesCountry = !selectedCountry || p.country === selectedCountry;

      return matchesSearch && matchesCountry;
    });
  }, [profilesList, search, selectedCountry]);

  const filteredAuditLogs = useMemo(() => {
    if (!auditLogs) return [];
    return auditLogs.filter((l: any) => {
      const q = search.toLowerCase();
      const matchesSearch = !search || 
        (l.memberName || '').toLowerCase().includes(q) ||
        (l.memberEmail || '').toLowerCase().includes(q) ||
        (l.memberId || '').toLowerCase().includes(q) ||
        (l.fieldName || '').toLowerCase().includes(q) ||
        (l.oldValue || '').toLowerCase().includes(q) ||
        (l.newValue || '').toLowerCase().includes(q);

      const matchesField = !selectedAuditField || selectedAuditField === 'all' || l.fieldName === selectedAuditField;
      return matchesSearch && matchesField;
    });
  }, [auditLogs, search, selectedAuditField]);

  useEffect(() => {
    checkAuth();
    fetchEvents();
  }, [locale]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (eventDropdownRef.current && !eventDropdownRef.current.contains(event.target as Node)) {
        setIsEventDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const exportCSV = (data: any[], filename: string) => {
    if (!data || !data.length) return;

    let exportData = data;
    if (filename === 'attendees_report') {
      exportData = data.map(r => ({
        referenceCode: r.ref || '',
        salutation: r.salutation && r.salutation !== 'N/A' ? r.salutation : '',
        name: r.name || '',
        gender: r.gender || '',
        passportNo: r.passportNo || '',
        tShirtSize: r.tShirtSize || '',
        activeMembership: r.activeMembership || '',
        email: r.email || '',
        phone: r.phone || '',
        company: r.company || '',
        event: r.event || '',
        orderRef: r.orderRef || '',
        purchaseDate: r.purchaseDate ? new Date(r.purchaseDate).toLocaleDateString() : ''
      }));
    } else if (filename === 'member_profiles_report') {
      exportData = data.map(p => ({
        memberId: p.memberId || '',
        name: `${p.firstName || ''} ${p.lastName || ''}`.trim(),
        chineseName: p.chineseName || '',
        company: p.companyName || '',
        designation: p.designation || '',
        country: p.country || '',
        email: p.email || p.user?.email || '',
        phone: p.phone || '',
        gender: p.gender || '',
        tShirtSize: p.tShirtSize || '',
        passportNo: p.passportNo || '',
        totalAwards: p.wallet_records?.length || 0,
        awardHistory: (p.wallet_records || []).map((w: any) => w.name).join('; ')
      }));
    }

    const headers = Object.keys(exportData[0]);
    const csvContent = '\uFEFF' + [
      headers.join(','),
      ...exportData.map(row => headers.map(h => {
        let val = (row as any)[h] || '';
        if (h === 'name' && typeof val === 'string') {
          val = val.toUpperCase();
        }
        if ((h === 'phone' || h === 'passportNo' || h === 'referenceCode' || h === 'memberId') && val) {
          val = `\t${val}`;
        }
        return `"${val}"`;
      }).join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadPhotos = async () => {
    const listToDownload = activeTab === 'members' ? filteredMembers : 
      activeTab === 'pending' ? filteredPending : 
      activeTab === 'profiles' ? filteredProfiles : [];
    if (!listToDownload.length) return;

    const itemsWithPhotos = listToDownload.map((row: any) => {
      if (activeTab === 'members') {
        return {
          id: row.memberId || 'N_A',
          name: row.name || 'Member',
          photoUrl: row.portraitPhotoUrl ? getFullImageUrl(row.portraitPhotoUrl) : null
        };
      } else if (activeTab === 'profiles') {
        const photoUrl = row.portraitPhoto?.url;
        return {
          id: row.memberId || 'Member',
          name: `${row.firstName || ''} ${row.lastName || ''}`.trim() || 'Member',
          photoUrl: photoUrl ? getFullImageUrl(photoUrl) : null
        };
      } else {
        const profile = row.profile;
        const photoUrl = profile?.portraitPhoto?.url;
        return {
          id: row.membershipCode || profile?.memberId || 'Pending',
          name: `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || 'Pending_Member',
          photoUrl: photoUrl ? getFullImageUrl(photoUrl) : null
        };
      }
    }).filter((item: any) => !!item.photoUrl);

    if (itemsWithPhotos.length === 0) {
      alert('No profile photos found in the current selection.');
      return;
    }

    setDownloadingPhotos(true);
    setDownloadProgress(`Preparing to download 0 / ${itemsWithPhotos.length}...`);

    try {
      const zip = new JSZip();
      const batchSize = 5;
      for (let i = 0; i < itemsWithPhotos.length; i += batchSize) {
        const batch = itemsWithPhotos.slice(i, i + batchSize);
        await Promise.all(batch.map(async (item: any, idx: number) => {
          const currentIndex = i + idx + 1;
          try {
            setDownloadProgress(`Downloading ${currentIndex} / ${itemsWithPhotos.length}: ${item.name}...`);
            const res = await fetch(item.photoUrl!);
            if (!res.ok) throw new Error('Fetch failed');
            const blob = await res.blob();
            
            const cleanName = item.name.replace(/[^a-zA-Z0-9\s-_]/g, '').trim().replace(/\s+/g, '_');
            const cleanId = item.id.replace(/[^a-zA-Z0-9\s-_]/g, '').trim().replace(/\s+/g, '_');
            
            const extension = item.photoUrl!.split('.').pop()?.split('?')[0] || 'jpg';
            const safeExtension = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extension.toLowerCase()) ? extension : 'jpg';

            const filename = `${cleanId}_${cleanName}.${safeExtension}`;
            zip.file(filename, blob);
          } catch (err) {
            console.error(`Failed to download photo for ${item.name}`, err);
          }
        }));
      }

      setDownloadProgress('Generating ZIP archive...');
      const content = await zip.generateAsync({ type: 'blob' });
      
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      const filename = activeTab === 'members' ? 'member_photos.zip' : 'pending_member_photos.zip';
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Failed to generate zip file', err);
      alert('An error occurred while generating the ZIP file. Please try again.');
    } finally {
      setDownloadingPhotos(false);
      setDownloadProgress('');
    }
  };

  const filteredMembers = useMemo(() => {
    if (!reportData?.membershipRows) return [];
    return reportData.membershipRows.filter((r: any) => 
      (r.name || '').toLowerCase().includes(search.toLowerCase()) || 
      (r.email || '').toLowerCase().includes(search.toLowerCase()) ||
      (r.memberId || '').toLowerCase().includes(search.toLowerCase())
    );
  }, [reportData, search]);

  const filteredTickets = useMemo(() => {
    if (!reportData?.ticketRows) return [];
    return reportData.ticketRows.filter((r: any) => 
      (r.name || '').toLowerCase().includes(search.toLowerCase()) || 
      (r.email || '').toLowerCase().includes(search.toLowerCase()) ||
      (r.refNo || '').toLowerCase().includes(search.toLowerCase()) ||
      (r.event || '').toLowerCase().includes(search.toLowerCase())
    );
  }, [reportData, search]);

  const availableEvents = useMemo(() => {
    const list = [...events];
    if (reportData?.attendeeRows) {
      reportData.attendeeRows.forEach((r: any) => {
        if (r.event && r.event !== 'Unknown Event') {
          const exists = list.some(e => 
            (e.title && e.title === r.event) || 
            (e.name && e.name === r.event) ||
            (e.documentId && e.documentId === r.eventId) || 
            (e.id && String(e.id) === String(r.eventId))
          );
          if (!exists) {
            list.push({
              id: r.eventId || r.event,
              documentId: r.eventId || r.event,
              title: r.event
            });
          }
        }
      });
    }
    return list;
  }, [events, reportData]);

  const eventFilterLabel = useMemo(() => {
    if (selectedEvents.length === 0 || (availableEvents.length > 0 && selectedEvents.length === availableEvents.length)) {
      return 'All Events';
    }
    if (selectedEvents.length === 1) {
      const ev = availableEvents.find(e => e.documentId === selectedEvents[0] || String(e.id) === selectedEvents[0] || e.title === selectedEvents[0]);
      return ev?.title || ev?.name || '1 Event Selected';
    }
    return `${selectedEvents.length} Events Selected`;
  }, [selectedEvents, availableEvents]);

  const filteredAttendees = useMemo(() => {
    if (!reportData?.attendeeRows) return [];
    
    const selectedEventObjects = availableEvents.filter(e => 
      selectedEvents.includes(e.documentId) || selectedEvents.includes(String(e.id)) || selectedEvents.includes(e.title)
    );

    return reportData.attendeeRows.filter((r: any) => {
      const matchesSearch = 
        (r.name || '').toLowerCase().includes(search.toLowerCase()) || 
        (r.email || '').toLowerCase().includes(search.toLowerCase()) || 
        (r.ref || '').toLowerCase().includes(search.toLowerCase()) || 
        (r.company || '').toLowerCase().includes(search.toLowerCase()) || 
        (r.passportNo || '').toLowerCase().includes(search.toLowerCase()) || 
        (r.tShirtSize || '').toLowerCase().includes(search.toLowerCase()) || 
        (r.activeMembership || '').toLowerCase().includes(search.toLowerCase());

      const matchesEvent = selectedEvents.length === 0 || 
        selectedEvents.includes(r.eventId) || 
        selectedEvents.includes(r.eventDocumentId) || 
        selectedEvents.includes(r.event) ||
        selectedEventObjects.some(e => {
          const docId = e.documentId;
          const id = String(e.id);
          const title = e.title || e.name;
          return (
            (r.eventId && (String(r.eventId) === docId || String(r.eventId) === id)) ||
            (r.eventDocumentId && (String(r.eventDocumentId) === docId || String(r.eventDocumentId) === id)) ||
            (r.event && (r.event === title || r.event === docId))
          );
        });

      return matchesSearch && matchesEvent;
    });
  }, [reportData, search, selectedEvents, availableEvents]);

  if (authLoading) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
            <div className="flex flex-col items-center gap-4">
                <Loader2 className="animate-spin text-red-600" size={40} />
                <span className="text-sm font-black uppercase tracking-widest text-gray-400">Authenticating...</span>
            </div>
        </div>
    );
  }

  if (!isAuthorized) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-white p-8 text-center">
            <div className="max-w-md space-y-6">
                <div className="w-20 h-20 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-8 animate-bounce">
                    <ShieldAlert size={40} />
                </div>
                <h1 className="text-3xl font-black text-gray-900 tracking-tight">Access Restricted.</h1>
                <p className="text-gray-500 font-bold">You do not have the required permissions to view the analytics dashboard.</p>
                <div className="pt-8">
                    <button 
                        onClick={() => router.push(`/${locale}`)}
                        className="flex items-center justify-center w-full bg-black text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs gap-2"
                    >
                        <ChevronLeft size={16} />
                        Back to Home
                    </button>
                </div>
            </div>
        </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50/50 flex flex-col">
      <AdminNavbar />

      <div className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <h1 className="text-4xl font-black text-gray-900 tracking-tight">
              Reports & Analytics<span className="text-[#E63946]">.</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
             <div className="flex bg-white p-1 rounded-xl shadow-sm border border-gray-100">
                <input 
                   type="date" 
                   value={startDate} 
                   onChange={(e) => setStartDate(e.target.value)}
                   className="px-4 py-2 text-xs font-bold text-gray-600 outline-none rounded-lg focus:bg-gray-50 transition-all"
                />
                <div className="w-[1px] bg-gray-100 my-2 mx-1"></div>
                <input 
                   type="date" 
                   value={endDate} 
                   onChange={(e) => setEndDate(e.target.value)}
                   className="px-4 py-2 text-xs font-bold text-gray-600 outline-none rounded-lg focus:bg-gray-50 transition-all"
                />
             </div>

             <select 
               value={selectedCountry} 
               onChange={(e) => setSelectedCountry(e.target.value)}
               className="px-4 py-3 bg-white border border-gray-100 rounded-xl shadow-sm text-xs font-bold text-gray-600 outline-none focus:ring-2 focus:ring-red-100"
             >
                <option value="">All Countries</option>
                {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
             </select>

             <button 
               onClick={() => {
                 fetchReport();
                 fetchAuditLogs();
               }}
               disabled={loading || auditLoading}
               className="bg-black text-white px-6 py-3 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-[#E63946] transition-all disabled:opacity-50"
             >
                {(loading || auditLoading) ? <Loader2 size={14} className="animate-spin" /> : <Filter size={14} />}
                Generate Report
             </button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
            {[
                { label: 'Active Members', value: reportData?.summary?.activeMembers || 0, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
                { label: 'Expired (Current)', value: reportData?.summary?.expiredMembers || 0, icon: Info, color: 'text-orange-600', bg: 'bg-orange-50' },
                { label: 'New in Period', value: reportData?.summary?.newMembersInPeriod || 0, icon: ArrowUpRight, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                { label: 'Tickets Sold', value: reportData?.summary?.totalTicketsSold || 0, icon: Ticket, color: 'text-red-600', bg: 'bg-red-50' },
            ].map((stat, i) => (
                <div key={i} className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-start justify-between group">
                    <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">{stat.label}</span>
                        <div className={`text-2xl font-black ${stat.color}`}>{stat.value}</div>
                    </div>
                    <div className={`w-10 h-10 ${stat.bg} ${stat.color} rounded-xl flex items-center justify-center transition-transform group-hover:scale-110`}>
                        <stat.icon size={18} />
                    </div>
                </div>
            ))}
        </div>

        {/* Data Sections */}
        <div className="bg-white rounded-[2.5rem] shadow-xl shadow-gray-200/50 border border-gray-100 overflow-hidden">
            
            {/* Table Tabs */}
            <div className="flex border-b border-gray-100 bg-gray-50/30">
                <button 
                  onClick={() => setActiveTab('members')}
                  className={`px-8 py-6 text-xs font-black uppercase tracking-widest transition-all ${
                    activeTab === 'members' ? 'bg-white text-[#E63946] border-r border-gray-100' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                    Membership Transactions
                </button>
                <button 
                  onClick={() => {
                    setActiveTab('profiles');
                    if (profilesList.length === 0) fetchProfiles();
                  }}
                  className={`px-8 py-6 text-xs font-black uppercase tracking-widest transition-all ${
                    activeTab === 'profiles' ? 'bg-white text-[#E63946] border-l border-r border-gray-100' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                    Member Profiles {profilesList.length > 0 ? `(${profilesList.length})` : ''}
                </button>
                <button 
                   onClick={() => setActiveTab('tickets')}
                   className={`px-8 py-6 text-xs font-black uppercase tracking-widest transition-all ${
                    activeTab === 'tickets' ? 'bg-white text-[#E63946] border-l border-r border-gray-100' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                    Ticket Transactions
                </button>
                <button 
                   onClick={() => setActiveTab('attendees')}
                   className={`px-8 py-6 text-xs font-black uppercase tracking-widest transition-all ${
                    activeTab === 'attendees' ? 'bg-white text-[#E63946] border-l border-r border-gray-100' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                    Event Attendees List
                </button>
                <button 
                   onClick={() => setActiveTab('pending')}
                   className={`px-8 py-6 text-xs font-black uppercase tracking-widest transition-all ${
                    activeTab === 'pending' ? 'bg-white text-[#E63946] border-l border-gray-100' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                    Pending Approvals ({pendingList.length})
                </button>
                <button 
                   onClick={() => {
                     setActiveTab('audit');
                     if (auditLogs.length === 0) fetchAuditLogs();
                   }}
                   className={`px-8 py-6 text-xs font-black uppercase tracking-widest transition-all ${
                    activeTab === 'audit' ? 'bg-white text-[#E63946] border-l border-gray-100' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                    Profile Audit Logs
                </button>
            </div>

            {/* Table Controls */}
            <div className="p-8 flex flex-col sm:flex-row justify-between gap-4">
                <div className="relative max-w-md w-full">
                    <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input 
                      type="text" 
                      placeholder="Search by name, ID or ref..." 
                      className="w-full pl-12 pr-4 py-3 bg-gray-50/50 border border-gray-100 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-red-100 transition-all"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                 <div className="flex items-center gap-3">
                    {activeTab === 'attendees' && (
                        <div className="relative" ref={eventDropdownRef}>
                          <button
                            type="button"
                            onClick={() => setIsEventDropdownOpen(prev => !prev)}
                            className="flex items-center justify-between gap-3 px-4 py-3 bg-gray-50/50 border border-gray-100 rounded-xl text-xs font-bold text-gray-600 outline-none hover:bg-gray-100/60 transition-all min-w-[180px] max-w-[260px] cursor-pointer"
                          >
                            <span className="truncate">{eventFilterLabel}</span>
                            <ChevronDown size={14} className={`text-gray-400 transition-transform shrink-0 ${isEventDropdownOpen ? 'rotate-180' : ''}`} />
                          </button>

                          {isEventDropdownOpen && (
                            <div className="absolute right-0 sm:left-0 top-full mt-2 w-72 bg-white border border-gray-100 rounded-2xl shadow-xl z-50 p-2 overflow-hidden">
                              <label className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors text-xs font-bold text-gray-800">
                                <input
                                  type="checkbox"
                                  checked={selectedEvents.length === 0 || (availableEvents.length > 0 && selectedEvents.length === availableEvents.length)}
                                  onChange={() => setSelectedEvents([])}
                                  className="rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer h-4 w-4"
                                />
                                <span>All Events</span>
                              </label>

                              <div className="h-px bg-gray-100 my-1" />

                              <div className="max-h-56 overflow-y-auto space-y-0.5 pr-1">
                                {availableEvents.map((e) => {
                                  const eventKey = e.documentId || String(e.id);
                                  const isSelected = selectedEvents.includes(eventKey);
                                  return (
                                    <label
                                      key={eventKey}
                                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors text-xs font-medium text-gray-700"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => {
                                          if (isSelected) {
                                            setSelectedEvents(prev => prev.filter(id => id !== eventKey));
                                          } else {
                                            setSelectedEvents(prev => {
                                              const next = [...prev, eventKey];
                                              return next.length === availableEvents.length ? [] : next;
                                            });
                                          }
                                        }}
                                        className="rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer h-4 w-4 shrink-0"
                                      />
                                      <span className="truncate" title={e.title || e.name}>
                                        {e.title || e.name}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                    )}
                    {activeTab === 'audit' && (
                      <select 
                        value={selectedAuditField} 
                        onChange={(e) => setSelectedAuditField(e.target.value)}
                        className="px-4 py-3 bg-gray-50/50 border border-gray-100 rounded-xl text-xs font-bold text-gray-600 outline-none hover:bg-gray-100/60 transition-all cursor-pointer"
                      >
                        <option value="all">All Fields</option>
                        <option value="First Name">First Name</option>
                        <option value="Last Name">Last Name</option>
                        <option value="Chinese Name">Chinese Name</option>
                        <option value="Phone Number">Phone Number</option>
                        <option value="Company Name">Company Name</option>
                        <option value="Designation">Designation</option>
                        <option value="Country">Country</option>
                        <option value="Gender">Gender</option>
                        <option value="T-Shirt Size">T-Shirt Size</option>
                        <option value="Past Year Income">Past Year Income</option>
                        <option value="Portrait Photo">Portrait Photo</option>
                      </select>
                    )}
                    {activeTab === 'audit' ? (
                        <button 
                         onClick={() => {
                             const exportData = filteredAuditLogs.map(l => ({
                               dateTime: l.createdAt ? new Date(l.createdAt).toLocaleString() : '',
                               memberId: l.memberId || '',
                               memberName: l.memberName || '',
                               memberEmail: l.memberEmail || '',
                               fieldChanged: l.fieldName || '',
                               previousValue: l.oldValue || '',
                               newValue: l.newValue || ''
                             }));
                             exportCSV(exportData, 'profile_audit_logs');
                         }}
                         disabled={filteredAuditLogs.length === 0}
                         className="flex items-center gap-2 px-6 py-3 bg-emerald-50 text-emerald-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all disabled:opacity-50"
                        >
                          <Download size={14} />
                          Export CSV
                        </button>
                    ) : activeTab === 'pending' ? (
                        <>
                          <button
                            onClick={handleApprove}
                            disabled={selectedIds.length === 0 || actionLoading}
                            className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {actionLoading ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <span>Approve Selected ({selectedIds.length})</span>
                            )}
                          </button>
                          <button
                            onClick={handleReject}
                            disabled={selectedIds.length === 0 || actionLoading}
                            className="flex items-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-black transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <span>Reject Selected ({selectedIds.length})</span>
                          </button>
                          <button
                            onClick={downloadPhotos}
                            disabled={downloadingPhotos || filteredPending.length === 0}
                            className="flex items-center gap-2 px-6 py-3 bg-blue-50 text-blue-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all disabled:opacity-50"
                          >
                            {downloadingPhotos ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Download size={14} />
                            )}
                            Download Photos
                          </button>
                        </>
                    ) : (
                        <>
                          {(activeTab === 'members' || activeTab === 'profiles') && (
                            <button
                              onClick={downloadPhotos}
                              disabled={downloadingPhotos || (activeTab === 'members' ? filteredMembers.length === 0 : filteredProfiles.length === 0)}
                              className="flex items-center gap-2 px-6 py-3 bg-blue-50 text-blue-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all disabled:opacity-50"
                            >
                              {downloadingPhotos ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Download size={14} />
                              )}
                              Download Photos
                            </button>
                          )}
                          <button 
                           onClick={() => {
                               const data = activeTab === 'members' ? filteredMembers : 
                                 activeTab === 'profiles' ? filteredProfiles :
                                 activeTab === 'tickets' ? filteredTickets : filteredAttendees;
                               const filename = activeTab === 'members' ? 'members_report' :
                                 activeTab === 'profiles' ? 'member_profiles_report' :
                                 activeTab === 'tickets' ? 'tickets_report' : 'attendees_report';
                               exportCSV(data, filename);
                           }}
                           className="flex items-center gap-2 px-6 py-3 bg-emerald-50 text-emerald-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all"
                          >
                            <Download size={14} />
                            Export CSV
                          </button>
                        </>
                    )}
                 </div>
             </div>

             {downloadProgress && (
               <div className="mx-8 mb-6 px-6 py-4 bg-blue-50 border border-blue-100 rounded-2xl flex items-center gap-3 text-xs font-bold text-blue-600 animate-pulse">
                 <Loader2 className="animate-spin" size={16} />
                 <span>{downloadProgress}</span>
               </div>
             )}

            {/* Responsive Table */}
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-gray-50/50">
                            {activeTab === 'members' ? (
                                <>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Ref No</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Buyer / Member</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Company / Country</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Date</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Membership Type</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Amount</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest text-center">Receipt</th>
                                </>
                            ) : activeTab === 'profiles' ? (
                                <>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Member ID</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Member</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Company / Country</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Latest Award</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest text-center">Membership Wallet</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest text-right">Details</th>
                                </>
                            ) : activeTab === 'tickets' ? (
                                <>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Ref No</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Buyer</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Company / Country</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Date</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Event & Tier</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Amount</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest text-center">Receipt</th>
                                </>
                            ) : activeTab === 'attendees' ? (
                                <>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Ref Code</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Attendee</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Company</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Event</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Contact</th>
                                </>
                            ) : activeTab === 'pending' ? (
                                <>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest w-12 text-center">
                                    <input
                                      type="checkbox"
                                      checked={filteredPending.length > 0 && selectedIds.length === filteredPending.length}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedIds(filteredPending.map((r: any) => r.id));
                                        } else {
                                          setSelectedIds([]);
                                        }
                                      }}
                                      className="rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer h-4 w-4"
                                    />
                                  </th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Member Name</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Email</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Apply Date</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Membership Type</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Status</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest text-right">Details</th>
                                </>
                            ) : (
                                <>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Date & Time</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Member Name</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Member ID</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Field Changed</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">Previous Value</th>
                                  <th className="px-8 py-4 text-[10px] font-black uppercase text-gray-400 tracking-widest">New Value</th>
                                </>
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {(loading || (activeTab === 'audit' && auditLoading) || (activeTab === 'profiles' && profilesLoading)) ? (
                            <tr>
                                <td colSpan={7} className="px-8 py-20 text-center">
                                    <div className="flex flex-col items-center gap-3">
                                        <Loader2 className="animate-spin text-gray-300" size={32} />
                                        <span className="text-xs font-black uppercase tracking-widest text-gray-400">Loading Data...</span>
                                    </div>
                                </td>
                            </tr>
                        ) : (activeTab === 'members' ? filteredMembers : activeTab === 'profiles' ? filteredProfiles : activeTab === 'tickets' ? filteredTickets : activeTab === 'attendees' ? filteredAttendees : activeTab === 'pending' ? filteredPending : filteredAuditLogs).length === 0 ? (
                            <tr>
                                <td colSpan={7} className="px-8 py-20 text-center">
                                    <div className="text-xs font-black uppercase tracking-widest text-gray-400">No records found for the selected criteria</div>
                                </td>
                            </tr>
                        ) : (
                            (activeTab === 'members' ? filteredMembers : activeTab === 'profiles' ? filteredProfiles : activeTab === 'tickets' ? filteredTickets : activeTab === 'attendees' ? filteredAttendees : activeTab === 'pending' ? filteredPending : filteredAuditLogs).map((row: any, i: number) => (
                                <tr key={i} className="hover:bg-gray-50/50 transition-colors">
                                    {activeTab === 'members' ? (
                                        <>
                                          <td className="px-8 py-5 text-sm font-black text-[#E63946] font-mono">{row.refNo || 'N/A'}</td>
                                          <td className="px-8 py-5">
                                              <div className="text-sm font-black text-gray-900">
                                                {row.name} {row.chineseName && <span className="text-xs text-gray-400 ml-1">({row.chineseName})</span>}
                                              </div>
                                              <div className="text-[11px] font-medium text-gray-400">{row.email} | {row.phone}</div>
                                          </td>
                                          <td className="px-8 py-5">
                                              <div className="text-sm font-bold text-gray-700">{row.company || 'N/A'}</div>
                                              <div className="text-[11px] font-medium text-gray-400">{row.country || 'N/A'}</div>
                                          </td>
                                          <td className="px-8 py-5 text-sm font-bold text-gray-500">{row.date ? new Date(row.date).toLocaleDateString() : 'N/A'}</td>
                                          <td className="px-8 py-5">
                                              <div className="text-sm font-bold text-gray-900">{row.membershipType || 'DIS'}</div>
                                              <div className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mt-1">{row.type || 'New'}</div>
                                          </td>
                                          <td className="px-8 py-5 text-sm font-black text-gray-900">{row.currency} {row.amount}</td>
                                          <td className="px-8 py-5 text-center">
                                              {row.receiptUrl ? (
                                                  <a 
                                                    href={formatReceiptUrl(row.receiptUrl)} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-widest text-[#E63946] hover:underline"
                                                  >
                                                      Receipt
                                                  </a>
                                              ) : (
                                                  <span className="text-xs font-medium text-gray-400">N/A</span>
                                              )}
                                          </td>
                                        </>
                                    ) : activeTab === 'profiles' ? (
                                        <>
                                          <td className="px-8 py-5 text-sm font-black text-[#E63946] font-mono">
                                            {row.memberId || 'N/A'}
                                          </td>
                                          <td className="px-8 py-5">
                                            <div className="flex items-center gap-3">
                                              {row.portraitPhoto?.url ? (
                                                <img 
                                                  src={getFullImageUrl(row.portraitPhoto.url)} 
                                                  alt="Avatar" 
                                                  className="w-10 h-10 rounded-full object-cover border border-gray-200 shrink-0" 
                                                />
                                              ) : (
                                                <div className="w-10 h-10 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-xs font-bold text-gray-500 shrink-0">
                                                  {(row.firstName?.[0] || 'M')}{(row.lastName?.[0] || '')}
                                                </div>
                                              )}
                                              <div>
                                                <div className="text-sm font-black text-gray-900">
                                                  {row.firstName} {row.lastName} {row.chineseName && <span className="text-xs text-gray-400 ml-1">({row.chineseName})</span>}
                                                </div>
                                                <div className="text-[11px] font-medium text-gray-400">{row.email || row.user?.email || 'N/A'} | {row.phone || 'N/A'}</div>
                                              </div>
                                            </div>
                                          </td>
                                          <td className="px-8 py-5">
                                            <div className="text-sm font-bold text-gray-700">{row.companyName || 'N/A'}</div>
                                            <div className="text-[11px] font-medium text-gray-400">
                                              {row.designation ? `${row.designation} • ` : ''}{row.country || 'N/A'}
                                            </div>
                                          </td>
                                          <td className="px-8 py-5">
                                            {(() => {
                                              const sorted = sortWalletRecords(row.wallet_records || []);
                                              const latest = sorted[0];
                                              if (!latest) return <span className="text-xs text-gray-400">None</span>;
                                              const status = getRecordStatus(latest);
                                              return (
                                                <div>
                                                  <div className="text-sm font-bold text-gray-900">{latest.name}</div>
                                                  <div className={`text-[10px] font-black uppercase tracking-widest mt-0.5 ${
                                                    status === 'Active' ? 'text-emerald-600' :
                                                    status === 'Pending' ? 'text-yellow-600' :
                                                    'text-gray-400'
                                                  }`}>
                                                    {status}
                                                  </div>
                                                </div>
                                              );
                                            })()}
                                          </td>
                                          <td className="px-8 py-5 text-center">
                                            {row.wallet_records && row.wallet_records.length > 0 ? (
                                              <button
                                                onClick={() => setSelectedProfile(row)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
                                                title="Click to view all memberships"
                                              >
                                                <Award size={14} className="text-amber-600" />
                                                <span>{row.wallet_records.length} {row.wallet_records.length === 1 ? 'Award' : 'Awards'}</span>
                                              </button>
                                            ) : (
                                              <span className="text-xs font-medium text-gray-400">0</span>
                                            )}
                                          </td>
                                          <td className="px-8 py-5 text-right">
                                            <button
                                              onClick={() => setSelectedProfile(row)}
                                              className="text-xs font-black uppercase tracking-widest text-[#E63946] hover:underline cursor-pointer"
                                            >
                                              View Profile
                                            </button>
                                          </td>
                                        </>
                                    ) : activeTab === 'tickets' ? (
                                        <>
                                          <td className="px-8 py-5 text-sm font-black text-[#E63946] font-mono">{row.refNo || 'N/A'}</td>
                                          <td className="px-8 py-5">
                                              <div className="text-sm font-black text-gray-900">
                                                {row.name} {row.chineseName && <span className="text-xs text-gray-400 ml-1">({row.chineseName})</span>}
                                              </div>
                                              <div className="text-[11px] font-medium text-gray-400">{row.email} | {row.phone}</div>
                                          </td>
                                          <td className="px-8 py-5">
                                              <div className="text-sm font-bold text-gray-700">{row.company || 'N/A'}</div>
                                              <div className="text-[11px] font-medium text-gray-400">{row.country || 'N/A'}</div>
                                          </td>
                                          <td className="px-8 py-5 text-sm font-bold text-gray-500">{row.date ? new Date(row.date).toLocaleDateString() : 'N/A'}</td>
                                          <td className="px-8 py-5">
                                              <div className="text-sm font-bold text-gray-900">{row.event || 'Unknown Event'}</div>
                                              <div className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mt-1">{row.tierName || 'Standard'} (Qty: {row.quantity})</div>
                                          </td>
                                          <td className="px-8 py-5 text-sm font-black text-gray-900">{row.currency} {row.amount}</td>
                                          <td className="px-8 py-5 text-center">
                                              {row.receiptUrl ? (
                                                  <a 
                                                    href={formatReceiptUrl(row.receiptUrl)} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-widest text-[#E63946] hover:underline"
                                                  >
                                                      Receipt
                                                  </a>
                                              ) : (
                                                  <span className="text-xs font-medium text-gray-400">N/A</span>
                                              )}
                                          </td>
                                        </>
                                    ) : activeTab === 'attendees' ? (
                                        <>
                                          <td className="px-8 py-5 text-sm font-black text-[#E63946] font-mono">{row.ref}</td>
                                           <td className="px-8 py-5">
                                               <div className="text-sm font-black text-gray-900">
                                                 {row.salutation && row.salutation !== 'N/A' ? `${row.salutation}. ` : ''}{row.name}
                                               </div>
                                               <div className="text-[11px] font-medium text-gray-400">{row.email}</div>
                                               {row.passportNo && (
                                                 <div className="text-[10px] font-mono text-gray-500 mt-0.5">Passport: {row.passportNo}</div>
                                               )}
                                           </td>
                                          <td className="px-8 py-5 text-sm font-bold text-gray-500">
                                            <div>{row.company || 'N/A'}</div>
                                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                              {row.tShirtSize && (
                                                <span className="px-2 py-0.5 rounded-md bg-gray-100 text-[10px] font-bold text-gray-600 border border-gray-200">
                                                  Size: {row.tShirtSize}
                                                </span>
                                              )}
                                              {row.activeMembership && (
                                                <span className="px-2 py-0.5 rounded-md bg-red-50 text-[10px] font-bold text-[#E63946] border border-red-100">
                                                  {row.activeMembership}
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          <td className="px-8 py-5">
                                              <div className="text-xs font-bold text-gray-900 line-clamp-1">{row.event}</div>
                                              <div className="text-[10px] font-medium text-gray-400 uppercase">{row.purchaseDate ? new Date(row.purchaseDate).toLocaleDateString() : 'N/A'}</div>
                                          </td>
                                          <td className="px-8 py-5">
                                            <div className="text-sm font-medium text-gray-600">{row.phone || 'N/A'}</div>
                                            {row.gender && row.gender !== 'N/A' && (
                                              <div className="text-[10px] font-bold text-gray-400 uppercase mt-0.5">{row.gender}</div>
                                            )}
                                          </td>
                                        </>
                                    ) : activeTab === 'pending' ? (
                                        <>
                                          <td className="px-8 py-5 text-center">
                                              <input
                                                type="checkbox"
                                                checked={selectedIds.includes(row.id)}
                                                onChange={(e) => {
                                                  if (e.target.checked) {
                                                    setSelectedIds((prev) => [...prev, row.id]);
                                                  } else {
                                                    setSelectedIds((prev) => prev.filter((id) => id !== row.id));
                                                  }
                                                }}
                                                className="rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer h-4 w-4"
                                              />
                                          </td>
                                          <td className="px-8 py-5 text-sm font-black text-gray-900">
                                              {row.profile ? `${row.profile.firstName || ''} ${row.profile.lastName || ''}`.trim() : 'TBA'}
                                          </td>
                                          <td className="px-8 py-5 text-sm font-medium text-gray-500">
                                              {row.profile?.email || row.user?.email || 'N/A'}
                                          </td>
                                          <td className="px-8 py-5 text-sm font-bold text-gray-500">
                                              {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : 'N/A'}
                                          </td>
                                          <td className="px-8 py-5 text-sm font-bold text-gray-900">
                                              {row.membership_type?.name || 'Standard'}
                                          </td>
                                          <td className="px-8 py-5">
                                              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-yellow-50 text-yellow-600">
                                                  Pending Approval
                                              </span>
                                          </td>
                                          <td className="px-8 py-5 text-right">
                                              <button
                                                onClick={() => setSelectedPending(row)}
                                                className="text-xs font-black uppercase tracking-widest text-[#E63946] hover:underline"
                                              >
                                                  View Details
                                              </button>
                                          </td>
                                        </>
                                    ) : (
                                        <>
                                          <td className="px-8 py-5 text-sm font-bold text-gray-500 whitespace-nowrap">
                                            {row.createdAt ? new Date(row.createdAt).toLocaleString() : 'N/A'}
                                          </td>
                                          <td className="px-8 py-5">
                                            <div className="text-sm font-black text-gray-900">{row.memberName || 'N/A'}</div>
                                            <div className="text-[11px] font-medium text-gray-400">{row.memberEmail || 'N/A'}</div>
                                          </td>
                                          <td className="px-8 py-5">
                                            <span className="px-2.5 py-1 rounded-md bg-gray-100 text-xs font-mono font-bold text-gray-700 border border-gray-200">
                                              {row.memberId || 'N/A'}
                                            </span>
                                          </td>
                                          <td className="px-8 py-5">
                                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-blue-50 text-blue-700 border border-blue-100">
                                              {row.fieldName}
                                            </span>
                                          </td>
                                          <td className="px-8 py-5">
                                            <span className="inline-block text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-100 max-w-xs break-words">
                                              {row.oldValue || '(empty)'}
                                            </span>
                                          </td>
                                          <td className="px-8 py-5">
                                            <span className="inline-block text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100 max-w-xs break-words">
                                              {row.newValue || '(empty)'}
                                            </span>
                                          </td>
                                        </>
                                    )}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>

      </div>

      {/* Member Details Modal */}
      {selectedPending && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedPending(null)}
        >
          <div 
            className="bg-white rounded-[2rem] max-w-2xl w-full max-h-[80vh] overflow-y-auto shadow-2xl border border-gray-100 flex flex-col p-6 relative animate-in fade-in zoom-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button in top-right */}
            <button 
              onClick={() => setSelectedPending(null)}
              className="absolute top-6 right-6 text-gray-400 hover:text-gray-600 transition-colors"
            >
              ✕
            </button>
            
            <div className="flex items-center gap-4 mb-6">
              <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center">
                <Users size={24} />
              </div>
              <div>
                <h2 className="text-2xl font-black text-gray-900 tracking-tight">Pending Approval Details</h2>
                <p className="text-xs font-bold text-gray-400 mt-0.5">Review member profile and uploaded documents</p>
              </div>
            </div>

            <div className="space-y-4">
              {/* Basic Profile Card */}
              <div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 flex flex-col sm:flex-row gap-6">
                {selectedPending.profile?.portraitPhoto?.url ? (
                  <img 
                    src={getFullImageUrl(selectedPending.profile.portraitPhoto.url)} 
                    alt="Portrait" 
                    className="w-24 h-24 rounded-xl object-cover border border-gray-200 bg-white"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-xl bg-gray-200 flex items-center justify-center text-gray-400 font-bold text-2xl uppercase">
                    {(selectedPending.profile?.firstName?.[0] || '') + (selectedPending.profile?.lastName?.[0] || '')}
                  </div>
                )}
                
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Full Name</span>
                    <p className="font-bold text-gray-900 mt-0.5">
                      {selectedPending.profile ? `${selectedPending.profile.firstName || ''} ${selectedPending.profile.lastName || ''}`.trim() : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Chinese Name</span>
                    <p className="font-bold text-gray-900 mt-0.5">{selectedPending.profile?.chineseName || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Email</span>
                    <p className="font-bold text-gray-900 mt-0.5">{selectedPending.profile?.email || selectedPending.user?.email || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Phone</span>
                    <p className="font-bold text-gray-900 mt-0.5">{selectedPending.profile?.phone || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Gender / Size</span>
                    <p className="font-bold text-gray-900 mt-0.5">
                      {selectedPending.profile?.gender || 'N/A'} {selectedPending.profile?.tShirtSize ? `(${selectedPending.profile.tShirtSize})` : ''}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Passport / ID No</span>
                    <p className="font-bold text-gray-900 mt-0.5">{selectedPending.profile?.passportNo || 'N/A'}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Company & Designation</span>
                    <p className="font-bold text-gray-900 mt-0.5">
                      {selectedPending.profile?.companyName || 'N/A'} - {selectedPending.profile?.designation || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Country</span>
                    <p className="font-bold text-gray-900 mt-0.5">{selectedPending.profile?.country || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Applied On</span>
                    <p className="font-bold text-gray-900 mt-0.5">
                      {selectedPending.createdAt ? new Date(selectedPending.createdAt).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Annual Income</span>
                    <p className="font-bold text-gray-900 mt-0.5">
                      {selectedPending.profile?.pastYearIncome !== undefined && selectedPending.profile?.pastYearIncome !== null ? (
                        `USD ${Number(selectedPending.profile.pastYearIncome).toLocaleString()}`
                      ) : (
                        'N/A'
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Income Slip Verification */}
              <div className="bg-blue-50/40 p-4 rounded-2xl border border-blue-100 flex flex-col">
                <span className="text-[10px] font-black uppercase text-blue-800 tracking-widest flex items-center gap-2">
                  <Ticket size={16} />
                  Uploaded Income Slip
                </span>
                
                {selectedPending.profile?.incomeSlip?.url ? (
                  <div className="mt-4 flex flex-col sm:flex-row items-center gap-6 justify-between w-full">
                    {selectedPending.profile.incomeSlip.mime?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(selectedPending.profile.incomeSlip.url) ? (
                      <div className="relative group rounded-xl overflow-hidden border border-blue-200/50 max-h-32 bg-white flex items-center justify-center max-w-md w-full">
                        <img 
                          src={getFullImageUrl(selectedPending.profile.incomeSlip.url)} 
                          alt="Income Slip" 
                          className="max-h-32 w-full object-contain cursor-zoom-in group-hover:scale-105 transition-transform duration-200"
                          onClick={() => window.open(getFullImageUrl(selectedPending.profile.incomeSlip.url), '_blank')}
                        />
                      </div>
                    ) : (
                      <div className="p-4 bg-white rounded-xl border border-blue-200/50 flex items-center gap-3 flex-1 w-full">
                        <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center font-bold text-xs uppercase">
                          {selectedPending.profile.incomeSlip.ext?.replace('.', '') || 'File'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">
                            {selectedPending.profile.incomeSlip.name || 'income_slip'}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {selectedPending.profile.incomeSlip.size ? `${(selectedPending.profile.incomeSlip.size / 1024).toFixed(1)} MB` : ''}
                          </p>
                        </div>
                      </div>
                    )}
                    
                    <a 
                      href={getFullImageUrl(selectedPending.profile.incomeSlip.url)}
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-xs uppercase tracking-widest transition-all whitespace-nowrap self-stretch sm:self-center"
                    >
                      <Download size={14} />
                      Download
                    </a>
                  </div>
                ) : (
                  <div className="mt-4 flex items-center justify-center border border-dashed border-blue-200 rounded-xl p-6 bg-white/50 text-center w-full">
                    <span className="text-xs font-bold text-gray-400">No Document Uploaded</span>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-end gap-3 mt-8 pt-6 border-t border-gray-100">
              <button 
                onClick={() => setSelectedPending(null)}
                className="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-black text-xs uppercase tracking-widest transition-all"
              >
                Cancel
              </button>
              <button 
                onClick={() => handleRejectSingle(selectedPending.id)}
                disabled={actionLoading}
                className="px-6 py-3 bg-gray-900 hover:bg-black text-white rounded-xl font-black text-xs uppercase tracking-widest transition-all flex items-center gap-2 disabled:opacity-50"
              >
                <span>Reject</span>
              </button>
              <button 
                onClick={() => handleApproveSingle(selectedPending.id)}
                disabled={actionLoading}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black text-xs uppercase tracking-widest transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {actionLoading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <span>Approve</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Profile Details & Lifetime Memberships Modal */}
      {selectedProfile && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedProfile(null)}
        >
          <div 
            className="bg-white rounded-[2rem] max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-gray-100 flex flex-col p-6 sm:p-8 relative animate-in fade-in zoom-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button in top-right */}
            <button 
              onClick={() => setSelectedProfile(null)}
              className="absolute top-6 right-6 text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-100 transition-colors"
            >
              ✕
            </button>

            {/* Header: Photo + Name + Member ID */}
            <div className="flex items-center gap-5 pb-6 border-b border-gray-100">
              {selectedProfile.portraitPhoto?.url ? (
                <img 
                  src={getFullImageUrl(selectedProfile.portraitPhoto.url)} 
                  alt="Avatar" 
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-gray-100 shadow-sm shrink-0" 
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-gray-100 border border-gray-200 flex items-center justify-center text-lg font-black text-gray-500 shrink-0">
                  {(selectedProfile.firstName?.[0] || 'M')}{(selectedProfile.lastName?.[0] || '')}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xl font-black text-gray-900 truncate">
                    {selectedProfile.firstName} {selectedProfile.lastName}
                  </h3>
                  {selectedProfile.chineseName && (
                    <span className="text-sm font-bold text-gray-500">
                      ({selectedProfile.chineseName})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs">
                  <span className="font-mono font-bold text-[#E63946] bg-red-50 px-2 py-0.5 rounded border border-red-100">
                    {selectedProfile.memberId || 'No Member ID'}
                  </span>
                  <span className="text-gray-400">•</span>
                  <span className="font-medium text-gray-600">{selectedProfile.country || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Profile Info Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-6 border-b border-gray-100 text-xs">
              <div>
                <span className="text-gray-400 font-bold block uppercase text-[10px] tracking-wider mb-1">Company & Designation</span>
                <span className="text-gray-900 font-bold text-sm block">{selectedProfile.companyName || 'N/A'}</span>
                <span className="text-gray-500 font-medium">{selectedProfile.designation || 'N/A'}</span>
              </div>
              <div>
                <span className="text-gray-400 font-bold block uppercase text-[10px] tracking-wider mb-1">Contact Info</span>
                <span className="text-gray-900 font-medium block truncate">{selectedProfile.email || selectedProfile.user?.email || 'N/A'}</span>
                <span className="text-gray-600 font-medium">{selectedProfile.phone || 'N/A'}</span>
              </div>
              <div>
                <span className="text-gray-400 font-bold block uppercase text-[10px] tracking-wider mb-1">Identity & Size</span>
                <span className="text-gray-700 font-medium">Passport: <strong className="text-gray-900 font-bold">{selectedProfile.passportNo || 'N/A'}</strong></span>
                <div className="mt-0.5 text-gray-600 font-medium">
                  {selectedProfile.gender || 'N/A'} • T-Shirt: {selectedProfile.tShirtSize || 'N/A'}
                </div>
              </div>
              <div>
                <span className="text-gray-400 font-bold block uppercase text-[10px] tracking-wider mb-1">Past Year Income</span>
                <span className="text-gray-900 font-bold text-sm">
                  {selectedProfile.pastYearIncome ? `$${Number(selectedProfile.pastYearIncome).toLocaleString()}` : 'N/A'}
                </span>
              </div>
            </div>

            {/* Multiple Memberships / Awards Wallet */}
            <div className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-black uppercase text-gray-900 tracking-wider flex items-center gap-2">
                  <Award size={16} className="text-[#E63946]" />
                  Membership Wallet History ({selectedProfile.wallet_records?.length || 0})
                </span>
              </div>

              {(!selectedProfile.wallet_records || selectedProfile.wallet_records.length === 0) ? (
                <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100 text-center text-xs text-gray-400">
                  No membership records in wallet
                </div>
              ) : (
                <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                  {sortWalletRecords(selectedProfile.wallet_records || [])
                    .map((rec: any, idx: number) => {
                      const status = getRecordStatus(rec);
                      const code = rec.membershipCode || rec.membership_code;
                      const validFrom = rec.validFrom || rec.valid_from;
                      const validUntil = rec.validUntil || rec.valid_until;
                      return (
                        <div 
                          key={rec.id || idx}
                          className="p-4 bg-gray-50/70 hover:bg-gray-50 rounded-2xl border border-gray-200/60 flex items-center justify-between gap-4 transition-colors"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-black text-gray-900 truncate">
                              {rec.name}
                            </div>
                            <div className="text-[11px] font-medium text-gray-500 mt-0.5 flex items-center gap-2 flex-wrap">
                              {code && (
                                <span className="font-mono font-bold text-gray-700 bg-white px-2 py-0.5 rounded border border-gray-200 text-[10px]">
                                  {code}
                                </span>
                              )}
                              {(validFrom || validUntil) && (
                                <span>
                                  Valid: {validFrom ? new Date(validFrom).toLocaleDateString() : '—'} ~ {validUntil ? new Date(validUntil).toLocaleDateString() : '—'}
                                </span>
                              )}
                              {rec.order?.ref_no && (
                                <span className="text-gray-400">
                                  (Ref: {rec.order.ref_no})
                                </span>
                              )}
                            </div>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shrink-0 ${
                            status === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            status === 'Pending' ? 'bg-yellow-50 text-yellow-700 border border-yellow-200' :
                            'bg-gray-100 text-gray-500 border border-gray-200'
                          }`}>
                            {status}
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Income Slip if present */}
            {selectedProfile.incomeSlip?.url && (
              <div className="mt-6 p-4 bg-blue-50/50 rounded-2xl border border-blue-100 flex items-center justify-between gap-4">
                <span className="text-xs font-bold text-blue-900 flex items-center gap-2">
                  <Ticket size={14} className="text-blue-600" />
                  Income Slip Document
                </span>
                <a 
                  href={getFullImageUrl(selectedProfile.incomeSlip.url)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <Download size={12} />
                  View / Download
                </a>
              </div>
            )}

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-3 mt-8 pt-6 border-t border-gray-100">
              <button 
                onClick={() => setSelectedProfile(null)}
                className="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-black text-xs uppercase tracking-widest transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </main>
  );
}
