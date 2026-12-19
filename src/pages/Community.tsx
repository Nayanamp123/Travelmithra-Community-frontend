import { useEffect, useState, useRef } from 'react';
import { adminAPI, profileAPI, type AdminCredentials } from '../api/client';

type CommunityMember = {
  id?: number;
  name: string;
  email?: string;
  phone?: string;
  role?: string;
  sales_executive?: string | null;
  joined?: string;
  referral_code?: string;
  referred_by_name?: string;
  date_of_birth?: string;
};

type CommunityProps = {
  currentUser: { id?: number; name: string; email: string; avatar?: string; role?: string } | null;
  adminCredentials?: AdminCredentials | null;
  memberOnly?: boolean;
};

const featuredStories = [
  {
    title: 'Vietnam Highlands Adventure',
    location: 'Vietnam',
    image:
      'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Thailand Island Escape',
    location: 'Thailand',
    image:
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Penang Heritage Trail',
    location: 'Malaysia',
    image:
      'https://images.unsplash.com/photo-1526481280693-3bfa7568e0f3?auto=format&fit=crop&w=900&q=80',
  },
];

const ageFromDateOfBirth = (dateOfBirth?: string) => {
  if (!dateOfBirth) return '-';
  const birthDate = new Date(`${dateOfBirth.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return '-';
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  if (today.getMonth() < birthDate.getMonth() || (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())) age -= 1;
  return age >= 0 ? String(age) : '-';
};

export default function Community({ currentUser, adminCredentials, memberOnly = false }: CommunityProps) {
  const storiesRef = useRef<HTMLElement | null>(null);
  const [showStories, setShowStories] = useState(false);

  useEffect(() => {
    if (showStories && storiesRef.current) {
      storiesRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [showStories]);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [membersError, setMembersError] = useState('');
  const [managing, setManaging] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const roleOrder: Record<string, number> = { superadmin: 0, admin: 0, team_lead: 1, agent: 2, sales_executive: 2, member: 3 };
  const visibleMembers = memberOnly ? members.filter((member) => member.role === 'member') : members;
  const sortedMembers = [...visibleMembers].sort((firstMember, secondMember) => {
    const roleDifference = (roleOrder[firstMember.role || 'member'] ?? 4) - (roleOrder[secondMember.role || 'member'] ?? 4);
    return roleDifference || firstMember.name.localeCompare(secondMember.name, undefined, { sensitivity: 'base' });
  });
  const isSuperAdmin = Boolean(adminCredentials) || currentUser?.role === 'superadmin';

  useEffect(() => {
    let isActive = true;

    (adminCredentials ? adminAPI.getUsers(adminCredentials) : profileAPI.getAllUsers())
      .then((registeredUsers: CommunityMember[]) => {
        if (!isActive) {
          return;
        }

        // normalize possible missing fields
        const normalized = registeredUsers.map((u) => ({
          ...u,
          email: (u as any).email,
          role: (u as any).role,
          sales_executive: (u as any).sales_executive || (u as any).salesExecutive || null,
          joined: (u as any).joined || (u as any).createdAt,
          referral_code: (u as any).referral_code,
          referred_by_name: (u as any).referred_by_name,
          date_of_birth: (u as any).date_of_birth || (u as any).dateOfBirth,
        }));

        setMembers(normalized);
        setMembersError('');
      })
      .catch((error) => {
        if (!isActive) {
          return;
        }

        setMembersError(error instanceof Error ? error.message : 'Failed to load registered users');
      })
      .finally(() => {
        if (isActive) {
          setLoadingMembers(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [adminCredentials]);

  const exportCSV = () => {
    if (visibleMembers.length === 0) return;
    const headers = ['id', 'name', 'email', 'role', 'referred_by', 'referral_code', 'joined'];
    const rows = visibleMembers.map((m) => [
      m.id ?? '',
      m.name,
      m.email ?? '',
      m.role ?? '',
      m.referred_by_name ?? '—',
      m.referral_code ?? '—',
      m.joined ?? '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'community_members.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateRole = async (userId?: number, role?: string) => {
    if (!userId || !role) return;
    try {
      await profileAPI.updateUserRole(userId, role, adminCredentials);
      setMembers((prev) => prev.map((m) => (m.id === userId ? { ...m, role } : m)));
      setActionMessage('Role updated');
      setTimeout(() => setActionMessage(''), 2500);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to update role');
      setTimeout(() => setActionMessage(''), 2500);
    }
  };

  const updateTeamLead = async (userId: number | undefined, salesExecutive: string) => {
    if (!userId) return;
    try {
      await profileAPI.updateUserTeamLead(userId, salesExecutive || null, adminCredentials);
      setMembers((prev) => prev.map((member) => member.id === userId ? { ...member, sales_executive: salesExecutive || null } : member));
      setActionMessage('Team Lead assignment updated');
      setTimeout(() => setActionMessage(''), 2500);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to assign Team Lead');
      setTimeout(() => setActionMessage(''), 2500);
    }
  };

  const removeUser = async (userId?: number) => {
    if (!userId) return;
    if (!confirm('Delete this user? This action is irreversible.')) return;
    try {
      await profileAPI.deleteUser(userId, adminCredentials);
      setMembers((prev) => prev.filter((m) => m.id !== userId));
      setActionMessage('User deleted');
      setTimeout(() => setActionMessage(''), 2500);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to delete user');
      setTimeout(() => setActionMessage(''), 2500);
    }
  };

  return (
    <section className="crm-page" id="community">
      <div className="crm-toolbar">
        <div><h2>Member Management</h2><p>Manage registered community members and their assigned agents.</p></div>
      </div>

      <div className="crm-card community-members-card">

        {loadingMembers && <p>Loading registered users...</p>}
        {membersError && <div className="error-message">{membersError}</div>}
        {isSuperAdmin && (
          <div style={{ marginBottom: 16, display: 'flex', gap: 8 }}>
            <button className="crm-primary" onClick={() => setManaging((m) => !m)}>
              {managing ? 'Close Manager' : 'Manage Members'}
            </button>
            <button className="crm-primary" onClick={exportCSV}>
              Export CSV
            </button>
            {actionMessage && <span style={{ marginLeft: 8 }}>{actionMessage}</span>}
          </div>
        )}

        {!loadingMembers && !membersError && (
            <div className="community-members-table-wrap">
              {sortedMembers.length > 0 ? (
                <table className="crm-table community-members-table">
                  <thead>
                    <tr>
                      <th scope="col">Member Name</th>
                      <th scope="col">Age</th>
                      <th scope="col">Sales Executive</th>
                      <th scope="col">Mobile</th>
                      <th scope="col">Mail ID</th>
                      {isSuperAdmin && <th scope="col">Role</th>}
                      {managing && isSuperAdmin && <th scope="col">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedMembers.map((member, index) => (
                      <tr key={member.id ?? `${member.name}-${index}`}>
                        <td>
                          <strong>{member.name}</strong>
                        </td>
                        <td>{ageFromDateOfBirth(member.date_of_birth)}</td>
                        <td>{member.sales_executive ?? 'Unassigned'}</td>
                        <td>{member.phone ?? '-'}</td>
                        <td>{member.email ?? '-'}</td>
                        {isSuperAdmin && <td>{member.role === 'superadmin' ? 'Admin' : member.role === 'team_lead' ? 'Team Lead' : member.role === 'sales_executive' ? 'Agent' : member.role === 'agent' ? 'Agent' : 'Member'}</td>}
                        {isSuperAdmin && (
                          <td>
                            <select
                              value={member.role ?? 'member'}
                              onChange={(e) => updateRole(member.id, e.target.value)}
                            >
                              <option value="member">member</option>
                              <option value="agent">agent</option>
                              <option value="sales_executive">sales_executive</option>
                              <option value="team_lead">team_lead</option>
                              <option value="superadmin">superadmin</option>
                            </select>
                            <select
                              style={{ marginLeft: 8 }}
                              value={member.sales_executive ?? ''}
                              onChange={(e) => updateTeamLead(member.id, e.target.value)}
                            >
                              <option value="">Unassigned</option>
                              {(member.role === 'agent' || member.role === 'sales_executive') ? <><option value="BISMI">BISMI</option><option value="DEVIKA">DEVIKA</option></> : <><option value="SANJU">SANJU</option><option value="UMA MAHESHWARI">UMA MAHESHWARI</option><option value="SHARNYA">SHARNYA</option><option value="ASWIN">ASWIN</option><option value="DEVIKA">DEVIKA</option><option value="BISMI">BISMI</option>{members.filter((candidate) => candidate.role === 'agent' || candidate.role === 'sales_executive').map((agent) => <option key={agent.id} value={agent.name}>{agent.name}</option>)}</>}
                            </select>
                            <button
                              style={{ marginLeft: 8 }}
                              onClick={() => removeUser(member.id)}
                              className="secondary-btn"
                            >
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No registered users found.</p>
              )}
            </div>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Travel Stories</h3>
          <p>Share and discover travel stories from our community members around the world.</p>
          <button
            className="primary-btn"
            onClick={() => setShowStories((s) => !s)}
            aria-expanded={showStories}
          >
            {showStories ? 'Hide Stories' : 'Explore Stories'}
          </button>
        </div>

        <div className="card">
          <h3>Destination Tips</h3>
          <p>Get insider tips and recommendations from travelers who have been there.</p>
          <button className="primary-btn">Browse Tips</button>
        </div>

        <div className="card">
          <h3>Travel Groups</h3>
          <p>Join groups based on destinations, interests, or travel styles.</p>
          <button className="primary-btn">Find Groups</button>
        </div>

        <div className="card">
          <h3>Events</h3>
          <p>Participate in meetups and events organized by our community.</p>
          <button className="primary-btn">View Events</button>
        </div>
      </div>

      {showStories && (
        <section className="previous-trips-section" ref={(el) => (storiesRef.current = el)}>
          <div className="section-heading">
            <h3>Featured Travel Stories</h3>
            <p>Explore recent community highlights from Vietnam, Thailand, and Malaysia.</p>
          </div>

          <div className="trip-gallery">
            {featuredStories.map((story) => (
              <article className="trip-photo-card" key={story.title}>
                <img src={story.image} alt={`${story.title} in ${story.location}`} />
                <div>
                  <h4>{story.title}</h4>
                  <p>{story.location}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
