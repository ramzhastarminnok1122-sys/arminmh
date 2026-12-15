import React from 'react';
import { Route, Routes } from 'react-router-dom';
import PublicCatalog from './pages/PublicCatalog';

// Fail-closed public presentation mode. Sensitive workflows remain unavailable until
// server-side identities, authorization, OTP and payment verification are implemented.
export default function App() {
  return (
    <Routes>
      <Route path="*" element={<PublicCatalog />} />
    </Routes>
  );
}
