(function () {
    const KEYS = {
        users: 'neurolink_users',
        currentUser: 'neurolink_current_user',
        currentSession: 'neurolink_current_session',
        appointments: 'neurolink_appointments',
        appointmentReceipt: 'neurolink_agendamento',
        mood: 'neurolink_mood',
        legacyMessages: 'neurolink_messages'
    };

    const ADMIN = {
        id: 'admin-master',
        name: 'Administrador Master',
        email: 'admin@link.com',
        password: 'admin123',
        type: 'Admin',
        status: 'Ativo'
    };

    const normalize = (value) => String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (error) {
            console.warn(`NeuroLink: dados inválidos em ${key}`, error);
            return fallback;
        }
    }

    function writeJSON(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
        return value;
    }

    function getUsers() {
        return readJSON(KEYS.users, []);
    }

    function saveUser(userData) {
        const users = getUsers();
        const cleanEmail = String(userData.email || '').trim().toLowerCase();
        if (!cleanEmail || !userData.password || !userData.name || !userData.type) {
            throw new Error('Preencha nome, e-mail, senha e perfil.');
        }
        if (users.some(user => normalize(user.email) === normalize(cleanEmail)) || normalize(cleanEmail) === normalize(ADMIN.email)) {
            throw new Error('Este e-mail já está cadastrado.');
        }

        const user = {
            id: userData.id || `USR-${Date.now()}`,
            status: userData.status || 'Ativo',
            createdAt: userData.createdAt || new Date().toISOString(),
            ...userData,
            email: cleanEmail
        };

        users.push(user);
        writeJSON(KEYS.users, users);
        return user;
    }

    function updateUser(id, patch) {
        const users = getUsers().map(user => user.id === id ? { ...user, ...patch } : user);
        writeJSON(KEYS.users, users);
        return users.find(user => user.id === id);
    }

    function deleteUser(id) {
        const users = getUsers().filter(user => user.id !== id);
        writeJSON(KEYS.users, users);
        return users;
    }

    function authenticate(email, password, role) {
        const requestedRole = normalize(role);
        const cleanEmail = String(email || '').trim().toLowerCase();
        const isAdmin = cleanEmail === ADMIN.email && password === ADMIN.password;
        const user = isAdmin ? ADMIN : getUsers().find(item =>
            normalize(item.email) === normalize(cleanEmail) &&
            item.password === password &&
            normalize(item.status || 'Ativo') === 'ativo'
        );

        if (!user) return null;
        if (requestedRole && requestedRole !== 'admin' && normalize(user.type) !== requestedRole) return null;
        if (requestedRole === 'admin' && normalize(user.type) !== 'admin') return null;

        const session = {
            id: user.id,
            name: user.name,
            email: user.email,
            type: user.type,
            loginAt: new Date().toISOString()
        };
        writeJSON(KEYS.currentSession, session);
        localStorage.setItem(KEYS.currentUser, user.name);
        return session;
    }

    function currentSession() {
        const session = readJSON(KEYS.currentSession, null);
        if (session) return session;

        const legacyName = localStorage.getItem(KEYS.currentUser);
        return legacyName ? { id: 'legacy', name: legacyName, type: 'Aluno' } : null;
    }

    function requireAuth(roles) {
        const session = currentSession();
        const allowed = Array.isArray(roles) ? roles.map(normalize) : [];
        if (!session || (allowed.length && !allowed.includes(normalize(session.type)))) {
            alert('Acesso negado. Por favor, realize o login para acessar esta área.');
            window.location.href = 'login.html';
            return null;
        }
        return session;
    }

    function logout() {
        localStorage.removeItem(KEYS.currentUser);
        localStorage.removeItem(KEYS.currentSession);
        window.location.href = 'index.html';
    }

    function getAppointments() {
        return readJSON(KEYS.appointments, []);
    }

    function saveAppointment(data) {
        const appointments = getAppointments();
        const appointment = {
            id: data.id || `APT-${Date.now()}`,
            status: data.status || 'Agendada',
            createdAt: data.createdAt || new Date().toISOString(),
            ...data
        };
        appointments.push(appointment);
        writeJSON(KEYS.appointments, appointments);
        writeJSON(KEYS.appointmentReceipt, appointment);
        return appointment;
    }

    function updateAppointment(id, patch) {
        const appointments = getAppointments().map(item => item.id === id ? { ...item, ...patch } : item);
        writeJSON(KEYS.appointments, appointments);
        return appointments.find(item => item.id === id);
    }

    function cancelAppointment(id) {
        return updateAppointment(id, { status: 'Cancelada', cancelledAt: new Date().toISOString() });
    }

    function activeAppointments() {
        return getAppointments().filter(item => item.status !== 'Cancelada');
    }

    function conversationKey(a, b) {
        const parts = [normalize(a || 'aluno'), normalize(b || 'psicologa responsavel')].sort();
        return `neurolink_messages_${parts.join('__')}`;
    }

    function getMessages(key) {
        if (!key || key === KEYS.legacyMessages) return readJSON(KEYS.legacyMessages, []);
        const messages = readJSON(key, []);
        if (messages.length) return messages;
        return readJSON(KEYS.legacyMessages, []);
    }

    function saveMessage(key, message) {
        const messages = getMessages(key);
        messages.push(message);
        writeJSON(key || KEYS.legacyMessages, messages);
        return messages;
    }

    function clearMessages(key) {
        localStorage.removeItem(key || KEYS.legacyMessages);
    }

    function listMessageKeys() {
        return Object.keys(localStorage).filter(key => key === KEYS.legacyMessages || key.startsWith('neurolink_messages_'));
    }

    function unreadCountFor(name) {
        return listMessageKeys().reduce((total, key) => {
            const messages = readJSON(key, []);
            const last = messages[messages.length - 1];
            return total + (last && last.sender !== name ? 1 : 0);
        }, 0);
    }

    function deleteMyLocalData() {
        const session = currentSession();
        const name = session && session.name;
        if (!name) return;

        writeJSON(KEYS.appointments, getAppointments().filter(item => item.studentName !== name));
        listMessageKeys().forEach(key => localStorage.removeItem(key));
        localStorage.removeItem(KEYS.mood);
        localStorage.removeItem(KEYS.appointmentReceipt);
        logout();
    }

    window.NeuroLink = {
        KEYS,
        ADMIN,
        normalize,
        readJSON,
        writeJSON,
        getUsers,
        saveUser,
        updateUser,
        deleteUser,
        authenticate,
        currentSession,
        requireAuth,
        logout,
        getAppointments,
        saveAppointment,
        updateAppointment,
        cancelAppointment,
        activeAppointments,
        conversationKey,
        getMessages,
        saveMessage,
        clearMessages,
        listMessageKeys,
        unreadCountFor,
        deleteMyLocalData
    };
})();
