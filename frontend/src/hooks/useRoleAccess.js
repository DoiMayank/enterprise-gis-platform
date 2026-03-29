import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

export default function useRoleAccess(allowedRoles = []) {
    const { user } = useContext(AuthContext);
    
    // If no roles specified, assume public/unrestricted
    if (!allowedRoles || allowedRoles.length === 0) return true;
    
    if (!user || !user.role) return false;

    // Check if the user's role exists in the allowed list
    return allowedRoles.includes(user.role);
}
