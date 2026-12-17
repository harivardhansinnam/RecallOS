import {
    BrowserRouter,
    Routes,
    Route,
    Navigate
} from "react-router";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Library from "./pages/Library";
import Revision from "./pages/Revision";

// Protect pages that require authentication.
function ProtectedRoute({ children }) {
    const token = localStorage.getItem("token");

    if (!token) {
        return <Navigate to="/" replace />;
    }

    return children;
}

function App() {
    return (
        <BrowserRouter>
            <Routes>
                {/* Public page */}
                <Route path="/" element={<Login />} />

                {/* Protected pages */}
                <Route
                    path="/dashboard"
                    element={
                        <ProtectedRoute>
                            <Dashboard />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/library"
                    element={
                        <ProtectedRoute>
                            <Library />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/revision"
                    element={
                        <ProtectedRoute>
                            <Revision />
                        </ProtectedRoute>
                    }
                />

                {/* Handle unknown URLs */}
                <Route
                    path="*"
                    element={<Navigate to="/" replace />}
                />
            </Routes>
        </BrowserRouter>
    );
}

export default App;