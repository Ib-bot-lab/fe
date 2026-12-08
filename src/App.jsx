import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { isFirebaseConfigured } from './firebase';

import Landing from './pages/public/Landing';
import Login from './pages/public/Login';
import Register from './pages/public/Register';
import Privacy from './pages/public/Privacy';
import PublicResults from './pages/public/PublicResults';
import Setup from './pages/public/Setup';
import ChangePassword from './pages/public/ChangePassword';
import { NotFound, Forbidden, ConfigMissing } from './pages/public/ErrorPages';

import AdminDashboard from './pages/admin/AdminDashboard';
import EventsList from './pages/admin/EventsList';
import EventWizard from './pages/admin/EventWizard';
import EventDetail from './pages/admin/EventDetail';
import PublishWizard from './pages/admin/PublishWizard';
import PitchDetailAdmin from './pages/admin/PitchDetailAdmin';
import Users from './pages/admin/Users';
import AuditLog from './pages/admin/AuditLog';
import AdminSettings from './pages/admin/AdminSettings';

import JudgeDashboard from './pages/judge/JudgeDashboard';
import ScoreWizard from './pages/judge/ScoreWizard';
import CompletedEvaluations from './pages/judge/CompletedEvaluations';

import PresenterDashboard from './pages/presenter/PresenterDashboard';
import PitchWizard from './pages/presenter/PitchWizard';
import PitchView from './pages/presenter/PitchView';
import MyResults from './pages/presenter/MyResults';

import Notifications from './pages/shared/Notifications';
import Profile from './pages/shared/Profile';

const admin = (el) => <ProtectedRoute roles={['admin']}>{el}</ProtectedRoute>;
const judge = (el) => <ProtectedRoute roles={['judge']}>{el}</ProtectedRoute>;
const presenter = (el) => <ProtectedRoute roles={['presenter']}>{el}</ProtectedRoute>;
const anyone = (el) => <ProtectedRoute>{el}</ProtectedRoute>;

export default function App() {
  if (!isFirebaseConfigured) return <ConfigMissing />;

  return (
    <Routes>
      <Route element={<Layout />}>
        {/* Public */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/results/:eventId" element={<PublicResults />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/change-password" element={anyone(<ChangePassword />)} />

        {/* Administrator */}
        <Route path="/admin" element={admin(<AdminDashboard />)} />
        <Route path="/admin/events" element={admin(<EventsList />)} />
        <Route path="/admin/events/new" element={admin(<EventWizard />)} />
        <Route path="/admin/events/:eventId" element={admin(<EventDetail />)} />
        <Route path="/admin/events/:eventId/edit" element={admin(<EventWizard />)} />
        <Route path="/admin/events/:eventId/publish" element={admin(<PublishWizard />)} />
        <Route path="/admin/pitches/:pitchId" element={admin(<PitchDetailAdmin />)} />
        <Route path="/admin/users" element={admin(<Users />)} />
        <Route path="/admin/audit" element={admin(<AuditLog />)} />
        <Route path="/admin/settings" element={admin(<AdminSettings />)} />

        {/* Evaluator / judge */}
        <Route path="/judge" element={judge(<JudgeDashboard />)} />
        <Route path="/judge/score/:eventId/:roundId/:pitchId" element={judge(<ScoreWizard />)} />
        <Route path="/judge/completed" element={judge(<CompletedEvaluations />)} />

        {/* Presenter */}
        <Route path="/presenter" element={presenter(<PresenterDashboard />)} />
        <Route path="/presenter/submit/:eventId" element={presenter(<PitchWizard />)} />
        <Route path="/presenter/pitch/:pitchId" element={presenter(<PitchView />)} />
        <Route path="/presenter/results/:pitchId" element={presenter(<MyResults />)} />

        {/* Shared */}
        <Route path="/notifications" element={anyone(<Notifications />)} />
        <Route path="/profile" element={anyone(<Profile />)} />
        <Route path="/403" element={<Forbidden />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
