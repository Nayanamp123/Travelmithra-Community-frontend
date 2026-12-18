const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const developmentApiBaseUrls = import.meta.env.DEV
  ? [ 'http://localhost:4001/api']
  : [];
const productionApiBaseUrls = import.meta.env.PROD
  ? ['https://dev-api.travelmithra.com/api']
  : [];

// Never send a production request to localhost. Vite replaces these values at
// build time, so a deployed build must receive VITE_API_BASE_URL from the
// hosting provider's environment variables.
const API_BASE_URL_CANDIDATES = [configuredApiBaseUrl, ...productionApiBaseUrls, ...developmentApiBaseUrls]
  .filter(Boolean)
  .map((baseUrl) => {
    const normalized = baseUrl!.replace(/\/$/, '');
    // The backend mounts its routes below /api. Accept either a complete
    // base URL or the API host alone so a Vercel env-var typo cannot produce
    // requests to /auth/* instead of /api/auth/*.
    return /\/api$/i.test(normalized) ? normalized : `${normalized}/api`;
  }) as string[];

const API_BASE_URL = API_BASE_URL_CANDIDATES[0];

function getCandidateUrls(path: string) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (/^https?:\/\//i.test(path)) {
    return [path];
  }

  return API_BASE_URL_CANDIDATES.map((baseUrl) => `${baseUrl}${normalizedPath}`);
}

async function request(path: string, options?: RequestInit): Promise<Response> {
  const candidates = getCandidateUrls(path);
  if (!candidates.length) {
    throw new Error('The production API URL is not configured. Set VITE_API_BASE_URL in the frontend deployment settings and redeploy.');
  }
  let lastError: Error | null = null;

  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, {
        ...options,
        cache: 'no-store',
        headers: { ...(options?.headers || {}), 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      });
      // During local development, an older backend may still be running on
      // the first fallback port. Continue to the next API when this endpoint
      // is not available there.
      if (response.status === 404 || response.status === 405) {
        lastError = new Error(`Endpoint unavailable at ${candidate}`);
        continue;
      }
      if (response.ok || response.status >= 400) {
        return response;
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw new Error(
    lastError
      ? lastError.message
      : `Unable to connect to the backend. Tried: ${candidates.join(', ')}`
  );
}

export type AdminCredentials = {
  username: string;
  password: string;
};

export type TeamLeadCredentials = {
  username: string;
  password: string;
};

// ===== USER AUTHENTICATION API =====

export const authAPI = {
  listAtcs: async () => {
    const response = await request('/auth/atcs');
    if (!response.ok) throw new Error('Could not load ATCs');
    return response.json() as Promise<{ name: string; email: string }[]>;
  },
  sendRegistrationOtp: async (payload: Record<string, unknown>) => {
    const response = await request('/auth/register/send-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Could not send registration OTP'); }
    return response.json();
  },
  verifyRegistrationOtp: async (challengeId: string, otp: string) => {
    const response = await request('/auth/register/verify-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ challengeId, otp }) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Registration OTP verification failed'); }
    return response.json();
  },
  register: async (name: string, username: string, phone: string, password: string, avatar?: string, referralCode?: string, termsAccepted = false, consultantId?: string, salesExecutive?: string, dateOfBirth?: string, role?: 'agent' | 'member') => {
    const response = await request('/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, username, phone, password, avatar, referralCode, termsAccepted, consultantId, salesExecutive, dateOfBirth, role }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Registration failed');
    }
    return response.json();
  },

  login: async (email: string, password: string) => {
    const response = await request('/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Login failed');
    }
    return response.json();
  },
  verifyAgentOtp: async (challengeId: string, otp: string) => {
    const response = await request('/auth/agent/verify-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ challengeId, otp }) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'OTP verification failed'); }
    return response.json();
  },
};

// ===== ADMIN MANAGEMENT API =====

function adminHeaders(credentials: AdminCredentials) {
  return {
    'Content-Type': 'application/json',
    'x-admin-username': credentials.username,
    'x-admin-password': credentials.password,
  };
}

export const adminAPI = {
  getBookings: async (credentials: AdminCredentials) => {
    const response = await request('/admin/bookings', { headers: adminHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch bookings');
    return response.json();
  },
  saveBooking: async (credentials: AdminCredentials, booking: Record<string, unknown>) => {
    const response = await request('/admin/bookings', { method: 'POST', headers: adminHeaders(credentials), body: JSON.stringify(booking) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to save booking'); }
    return response.json();
  },
  deleteBooking: async (credentials: AdminCredentials, id: string) => {
    const response = await request(`/admin/bookings/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders(credentials) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to delete booking'); }
    return response.json();
  },
  getRewards: async (credentials: AdminCredentials) => {
    const response = await request('/admin/rewards', { headers: adminHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch rewards');
    return response.json();
  },
  issueReward: async (credentials: AdminCredentials, reward: Record<string, unknown>) => {
    const response = await request('/admin/rewards', { method: 'POST', headers: adminHeaders(credentials), body: JSON.stringify(reward) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to issue reward'); }
    return response.json();
  },
  removeRewardFromSession: async (credentials: AdminCredentials, id: number) => {
    const response = await request(`/admin/rewards/${id}`, { method: 'DELETE', headers: adminHeaders(credentials) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to remove reward from session'); }
    return response.json();
  },
  getCustomers: async (credentials: AdminCredentials) => {
    const response = await request('/admin/customers', { headers: adminHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch customers');
    return response.json();
  },
  createCustomer: async (credentials: AdminCredentials, customer: Record<string, unknown>) => {
    const response = await request('/admin/customers', { method: 'POST', headers: adminHeaders(credentials), body: JSON.stringify(customer) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to save customer'); }
    return response.json();
  },
  updateBookingStatus: async (credentials: AdminCredentials, id: string, active: boolean) => {
    const response = await request(`/admin/bookings/${encodeURIComponent(id)}/status`, { method: 'PATCH', headers: adminHeaders(credentials), body: JSON.stringify({ active }) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to update booking status'); }
    return response.json();
  },
  sendOtp: async (credentials: AdminCredentials, email: string) => {
    const response = await request('/admin/send-otp', { method: 'POST', headers: adminHeaders(credentials), body: JSON.stringify({ email }) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to send OTP'); }
    return response.json();
  },
  verifyOtp: async (credentials: AdminCredentials, email: string, otp: string) => {
    const response = await request('/admin/verify-otp', { method: 'POST', headers: adminHeaders(credentials), body: JSON.stringify({ email, otp }) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Invalid OTP'); }
    return response.json();
  },
  login: async (username: string, password: string) => {
    const response = await request('/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Admin login failed');
    }
    return response.json();
  },

  getUsers: async (credentials: AdminCredentials) => {
    const response = await request('/admin/users', {
      headers: adminHeaders(credentials),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch members');
    }
    return response.json();
  },

  updateUserRole: async (credentials: AdminCredentials, userId: number, role: string) => {
    const response = await request(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: adminHeaders(credentials),
      body: JSON.stringify({ role }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to update user role');
    }
    return response.json();
  },

  deleteUser: async (credentials: AdminCredentials, userId: number) => {
    const response = await request(`/admin/users/${userId}`, {
      method: 'DELETE',
      headers: adminHeaders(credentials),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete user');
    }
    return response.json();
  },
};

export const agentAPI = {
  getSales: async (username: string) => {
    const response = await request('/agent/sales', { headers: { 'x-agent-username': username } });
    if (!response.ok) throw new Error('Failed to fetch your sales');
    return response.json();
  },
  getRewards: async (username: string) => {
    const response = await request('/agent/rewards', { headers: { 'x-agent-username': username } });
    if (!response.ok) throw new Error('Failed to fetch your rewards');
    return response.json();
  },
  deleteReward: async (username: string, rewardId: number) => {
    const response = await request(`/agent/rewards/${rewardId}`, { method: 'DELETE', headers: { 'x-agent-username': username } });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to remove reward'); }
    return response.json();
  },
  createSale: async (username: string, booking: Record<string, unknown>) => {
    const response = await request('/agent/sales', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-username': username }, body: JSON.stringify(booking) });
    if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Failed to add customer booking'); }
    return response.json();
  },
};

function teamLeadHeaders(credentials: TeamLeadCredentials) {
  return {
    'x-team-lead-username': credentials.username,
    'x-team-lead-password': credentials.password,
  };
}

export const teamLeadAPI = {
  getAgents: async (credentials: TeamLeadCredentials) => {
    const response = await request('/team-lead/agents', { headers: teamLeadHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch team agents');
    return response.json();
  },
  getMembers: async (credentials: TeamLeadCredentials) => {
    const response = await request('/team-lead/members', { headers: teamLeadHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch team members');
    return response.json();
  },
  getCustomers: async (credentials: TeamLeadCredentials) => {
    const response = await request('/team-lead/customers', { headers: teamLeadHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch customers');
    return response.json();
  },
  getBookings: async (credentials: TeamLeadCredentials) => {
    const response = await request('/team-lead/bookings', { headers: teamLeadHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch trip and payment details');
    return response.json();
  },
  getRewards: async (credentials: TeamLeadCredentials) => {
    const response = await request('/team-lead/rewards', { headers: teamLeadHeaders(credentials) });
    if (!response.ok) throw new Error('Failed to fetch team rewards');
    return response.json();
  },
};

// ===== USER PROFILE API =====

export const profileAPI = {
  getProfile: async (userId: number) => {
    const response = await fetch(`${API_BASE_URL}/profile/${userId}`);
    if (!response.ok) {
      throw new Error('Failed to fetch profile');
    }
    return response.json();
  },

  updateProfile: async (userId: number, name: string, email: string, avatar?: string) => {
    const response = await fetch(`${API_BASE_URL}/profile/${userId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, email, avatar }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to update profile');
    }
    return response.json();
  },

  getAllUsers: async () => {
    const response = await fetch(`${API_BASE_URL}/users`);
    if (!response.ok) {
      throw new Error('Failed to fetch users');
    }
    return response.json();
  },

  updateUserRole: async (userId: number, role: string, credentials?: AdminCredentials | null) => {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(credentials ? adminHeaders(credentials) : {}) },
      body: JSON.stringify({ role }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to update user role');
    }
    return response.json();
  },

  updateUserTeamLead: async (userId: number, salesExecutive: string | null, credentials?: AdminCredentials | null) => {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/team-lead`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(credentials ? adminHeaders(credentials) : {}) },
      body: JSON.stringify({ salesExecutive }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to assign Team Lead');
    }
    return response.json();
  },

  deleteUser: async (userId: number, credentials?: AdminCredentials | null) => {
    const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
      method: 'DELETE', headers: credentials ? adminHeaders(credentials) : undefined,
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete user');
    }
    return response.json();
  },
};

// ===== COMMUNITY API =====

export const communityAPI = {
  getCommunityStats: async () => {
    const response = await fetch(`${API_BASE_URL}/community`);
    if (!response.ok) {
      throw new Error('Failed to fetch community stats');
    }
    return response.json();
  },

  getStories: async () => {
    const response = await fetch(`${API_BASE_URL}/community/stories`);
    if (!response.ok) {
      throw new Error('Failed to fetch stories');
    }
    return response.json();
  },

  postStory: async (title: string, content: string, author: string) => {
    const response = await fetch(`${API_BASE_URL}/community/stories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title, content, author }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to post story');
    }
    return response.json();
  },

  getTips: async () => {
    const response = await fetch(`${API_BASE_URL}/community/tips`);
    if (!response.ok) {
      throw new Error('Failed to fetch tips');
    }
    return response.json();
  },

  postTip: async (title: string, content: string, author: string) => {
    const response = await fetch(`${API_BASE_URL}/community/tips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title, content, author }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to post tip');
    }
    return response.json();
  },
};

// ===== FEATURES API =====

export const featuresAPI = {
  getFeatures: async () => {
    const response = await fetch(`${API_BASE_URL}/features`);
    if (!response.ok) {
      throw new Error('Failed to fetch features');
    }
    return response.json();
  },
};

// ===== SUPPORT API =====

export const supportAPI = {
  getSupportInfo: async () => {
    const response = await fetch(`${API_BASE_URL}/support`);
    if (!response.ok) {
      throw new Error('Failed to fetch support info');
    }
    return response.json();
  },

  getTickets: async () => {
    const response = await fetch(`${API_BASE_URL}/support/tickets`);
    if (!response.ok) {
      throw new Error('Failed to fetch support tickets');
    }
    return response.json();
  },

  createTicket: async (subject: string, description: string, email: string) => {
    const response = await fetch(`${API_BASE_URL}/support/ticket`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ subject, description, email }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create support ticket');
    }
    return response.json();
  },
};
