
import axios from "axios";

// Create one reusable connection to our backend.
const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
    headers: {
        "Content-Type": "application/json"
    }
});

// Automatically attach the JWT token to requests.
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

// If the login has expired, go back to the login page from any screen.
api.interceptors.response.use(
    (response) => response,
    (error) => {
        // A wrong password also returns 401, so leave login errors alone.
        const isLoginRequest = error.config?.url === "/auth/login";

        if (error.response?.status === 401 && !isLoginRequest) {
            localStorage.removeItem("token");
            window.location.href = "/";
        }

        return Promise.reject(error);
    }
);

export default api;
