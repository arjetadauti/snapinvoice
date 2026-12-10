import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import './index.css'
import App from './App.tsx'
import { AuthProvider, RequireAuth } from './auth'
import { AppLayout, PublicLayout } from './pages/AppLayout'
import { Client } from './pages/Client'
import { Clients } from './pages/Clients'
import { NewClient } from './pages/NewClient'
import { Review } from './pages/Review'
import { SignIn } from './pages/SignIn'
import { SignUp } from './pages/SignUp'
import { Upload } from './pages/Upload'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<App />} />
          <Route element={<PublicLayout />}>
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
            {/* The client business's personal upload link: no account needed. */}
            <Route path="/u/:token" element={<Upload />} />
          </Route>
          <Route
            path="/app"
            element={
              <RequireAuth roles={['OWNER', 'ACCOUNTANT']}>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route index element={<Clients />} />
            <Route
              path="clients/new"
              element={
                <RequireAuth roles={['OWNER']}>
                  <NewClient />
                </RequireAuth>
              }
            />
            <Route path="clients/:id" element={<Client />} />
            <Route path="documents/:id" element={<Review />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
