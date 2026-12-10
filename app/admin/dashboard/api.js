import { getAdminToken } from '@/app/admin/adminSession';
function getAuthHeaders() {
  const token = getAdminToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '') + '/api/admin/dashboard';

export async function fetchDashboard() {
  const res = await fetch(API_BASE, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch dashboard');
  return res.json();
} 