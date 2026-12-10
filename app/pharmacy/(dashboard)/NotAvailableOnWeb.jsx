'use client';

import Link from 'next/link';
import { Smartphone } from 'lucide-react';

// P-17: shown instead of a screen the web portal no longer offers (not a raw 403).
export default function NotAvailableOnWeb() {
  return (
    <div className="max-w-md mx-auto text-center py-16 px-4">
      <Smartphone className="h-12 w-12 text-[#225F91] mx-auto" aria-hidden="true" />
      <h1 className="mt-4 text-xl font-bold text-gray-900">Not available on the web</h1>
      <p className="mt-2 text-gray-600">
        This part of Manzu Pharmacy now lives in the mobile app. Open the app on your phone to use it.
      </p>
      <Link href="/dashboard" className="inline-block mt-6 text-[#1ABA7F] font-semibold hover:underline">
        Back to the dashboard
      </Link>
    </div>
  );
}
