import { useState } from "react";
import { useNavigate } from "react-router";
import api from "../api";
import "./Login.css";

function Login() {
    const navigate = useNavigate();

    // Form state
    const [isRegistering, setIsRegistering] = useState(false);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    // UI state
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setMessage("");
        setLoading(true);

        try {
            if (isRegistering) {
                // Create a new account
                await api.post("/auth/register", {
                    name,
                    email,
                    password
                });

                setMessage("Account created! Please log in.");
                setIsRegistering(false);
                setPassword("");
            } else {
                // Log in an existing user
                const response = await api.post("/auth/login", {
                    email,
                    password
                });

                // Save JWT for future authenticated requests
                localStorage.setItem("token", response.data.token);

                // Navigate to dashboard
                navigate("/dashboard");
            }
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Something went wrong. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    const toggleMode = () => {
        setIsRegistering(!isRegistering);
        setError("");
        setMessage("");
    };

    return (
        <div className="auth-page">
            <div className="auth-card">

                <h1>RecallOS</h1>

                <p className="auth-subtitle">
                    Your Personal AI Learning Coach
                </p>

                <h2>
                    {isRegistering ? "Create Account" : "Welcome Back"}
                </h2>

                <p className="auth-description">
                    {isRegistering
                        ? "Start improving your learning and retention."
                        : "Log in to continue your learning journey."}
                </p>

                {error && (
                    <p className="auth-error">{error}</p>
                )}

                {message && (
                    <p className="auth-success">{message}</p>
                )}

                <form onSubmit={handleSubmit}>

                    {isRegistering && (
                        <div className="form-group">
                            <label htmlFor="name">Name</label>

                            <input
                                id="name"
                                type="text"
                                placeholder="Enter your name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                            />
                        </div>
                    )}

                    <div className="form-group">
                        <label htmlFor="email">Email</label>

                        <input
                            id="email"
                            type="email"
                            placeholder="Enter your email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">Password</label>

                        <input
                            id="password"
                            type="password"
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            minLength={8}
                            maxLength={72}
                            required
                        />
                    </div>

                    <button type="submit" disabled={loading}>
                        {loading
                            ? "Please wait..."
                            : isRegistering
                                ? "Create Account"
                                : "Log In"}
                    </button>

                </form>

                <p className="auth-toggle">
                    {isRegistering
                        ? "Already have an account?"
                        : "Don't have an account?"}

                    <button
                        type="button"
                        className="toggle-button"
                        onClick={toggleMode}
                    >
                        {isRegistering ? "Log In" : "Register"}
                    </button>
                </p>

            </div>
        </div>
    );
}

export default Login;