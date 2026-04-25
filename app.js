// Task Management Application
class TaskManagementApp {
    constructor() {
        this.currentUser = null;
        this.users = [];
        this.tasks = [];
        this.selectedTaskId = null;
        this.charts = {};
        this.filteredTasks = [];
        this.notifiedAssignments = new Set();
        this.init();
    }

    init() {
        this.loadFromStorage();
        this.showLoginView();
    }

    // Storage Management
    loadFromStorage() {
        const savedUsers = localStorage.getItem('users');
        const savedTasks = localStorage.getItem('tasks');

        this.users = savedUsers ? JSON.parse(savedUsers) : [
            {
                id: 'admin-1',
                name: 'Admin User',
                mobile: 'admin',
                pin: '6290',
                designation: 'Administrator',
                workingAreas: [],
                isAdmin: true,
                isCoAdmin: false
            }
        ];

        this.tasks = savedTasks ? JSON.parse(savedTasks) : [];
    }

    saveToStorage() {
        localStorage.setItem('users', JSON.stringify(this.users));
        localStorage.setItem('tasks', JSON.stringify(this.tasks));
    }

    getUserName(userId) {
        const user = this.users.find(u => u.id === userId);
        return user ? user.name : 'Unknown';
    }

    escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    getUserTagClass(userId) {
        const id = userId || 'unknown';
        const hash = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
        return `user-tag-${hash % 8}`;
    }

    getUserTagHtml(userId) {
        const name = this.getUserName(userId);
        return `<span class="user-tag ${this.getUserTagClass(userId)}">${this.escapeHtml(name)}</span>`;
    }

    getUserTagsHtml(userIds) {
        if (!Array.isArray(userIds) || userIds.length === 0) return '<span class="user-tag user-tag-0">Unknown</span>';
        return userIds.map(uid => this.getUserTagHtml(uid)).join(' ');
    }

    getNotificationStorageKey(userId) {
        return `notifiedAssignments:${userId}`;
    }

    loadNotifiedAssignments(userId) {
        const raw = localStorage.getItem(this.getNotificationStorageKey(userId));
        if (!raw) return new Set();
        try {
            const parsed = JSON.parse(raw);
            return new Set(Array.isArray(parsed) ? parsed : []);
        } catch (error) {
            return new Set();
        }
    }

    saveNotifiedAssignments() {
        if (!this.currentUser) return;
        localStorage.setItem(
            this.getNotificationStorageKey(this.currentUser.id),
            JSON.stringify([...this.notifiedAssignments])
        );
    }

    setupNotificationEvents() {
        window.addEventListener('storage', (event) => {
            if (event.key === 'tasks' && this.currentUser) {
                this.loadFromStorage();
                this.checkForNewAssignedTasks();
                this.refreshCurrentDashboard();
            }
        });
    }

    async requestNotificationPermission() {
        if (!('Notification' in window)) return;
        if (Notification.permission === 'default') {
            try {
                await Notification.requestPermission();
            } catch (error) {
                // Ignore if browser blocks notification permission request.
            }
        }
    }

    showToastNotification(message) {
        let toastContainer = document.getElementById('toastContainer');
        if (!toastContainer) {
            toastContainer = document.createElement('div');
            toastContainer.id = 'toastContainer';
            toastContainer.className = 'toast-container';
            document.body.appendChild(toastContainer);
        }

        const toast = document.createElement('div');
        toast.className = 'toast-notification';
        toast.innerHTML = `<span class="toast-icon">🔔</span><span>${this.escapeHtml(message)}</span>`;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 250);
        }, 3500);
    }

    pushSystemNotification(title, body) {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        try {
            new Notification(title, { body });
        } catch (error) {
            // Ignore runtime notification failures.
        }
    }

    checkForNewAssignedTasks() {
        if (!this.currentUser) return;
        const myNewTasks = this.tasks.filter(task =>
            task.assignees.includes(this.currentUser.id) &&
            task.createdBy !== this.currentUser.id &&
            !this.notifiedAssignments.has(task.id)
        );

        if (myNewTasks.length === 0) return;

        myNewTasks.forEach(task => {
            const assignedBy = this.getUserName(task.createdBy);
            const message = `New task "${task.title}" assigned by ${assignedBy}`;
            this.showToastNotification(message);
            this.pushSystemNotification('New Task Assigned', message);
            this.notifiedAssignments.add(task.id);
        });

        this.saveNotifiedAssignments();
    }

    handlePostLoginNotifications() {
        if (!this.currentUser) return;
        this.notifiedAssignments = this.loadNotifiedAssignments(this.currentUser.id);
        this.requestNotificationPermission();
        this.checkForNewAssignedTasks();
    }

    // View Management
    showView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        document.getElementById(viewId).classList.add('active');
    }

    showLoginView() {
        this.currentUser = null;
        this.showView('loginView');
    }

    showAdminDashboard() {
        this.showView('adminDashboardView');
        document.getElementById('adminCurrentUserName').textContent = this.currentUser.name;
        document.getElementById('adminCurrentUserDesignation').textContent = this.currentUser.designation || 'Administrator';
        this.populateAdminDashboard();
        this.handlePostLoginNotifications();
    }

    showUserDashboard() {
        this.showView('userDashboardView');
        document.getElementById('currentUserName').textContent = this.currentUser.name;
        document.getElementById('currentUserDepartment').textContent = this.currentUser.designation || 'User';
        this.populateUserDashboard();
        this.updateTaskAssigneeList('user');
        this.handlePostLoginNotifications();
    }

    // Login Functionality
    setupLoginEvents() {
        const loginBtn = document.getElementById('loginBtn');
        const loginMobileInput = document.getElementById('loginMobile');
        const loginPinInput = document.getElementById('loginPin');

        const handleLogin = () => {
            const mobile = loginMobileInput.value.trim();
            const pin = loginPinInput.value.trim();

            if (!mobile || !pin) {
                alert('Please enter mobile number and PIN');
                return;
            }

            const user = this.users.find(u => u.mobile === mobile && u.pin === pin);

            if (user) {
                this.currentUser = user;
                if (user.isAdmin || user.isCoAdmin) {
                    loginMobileInput.value = '';
                    loginPinInput.value = '';
                    this.showAdminDashboard();
                } else {
                    loginMobileInput.value = '';
                    loginPinInput.value = '';
                    this.showUserDashboard();
                }
            } else {
                alert('Invalid credentials');
            }
        };

        loginBtn.addEventListener('click', handleLogin);
        loginMobileInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') handleLogin();
        });
        loginPinInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') handleLogin();
        });
    }

    // User Management
    setupAdminEvents() {
        // Tab Navigation
        document.querySelectorAll('#adminDashboardView .tab-btn[data-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.getAttribute('data-tab');
                document.querySelectorAll('#adminDashboardView .tab-btn[data-tab]').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('#adminDashboardView .tab-content').forEach(t => t.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById(tabId).classList.add('active');
            });
        });

        // Add User Form
        const showAddUserFormBtn = document.getElementById('showAddUserFormBtn');
        const addUserForm = document.getElementById('addUserForm');
        const cancelAddUserBtn = document.getElementById('cancelAddUserBtn');
        const addUserBtn = document.getElementById('addUserBtn');

        showAddUserFormBtn.addEventListener('click', () => {
            addUserForm.classList.remove('hidden');
        });

        cancelAddUserBtn.addEventListener('click', () => {
            addUserForm.classList.add('hidden');
            this.clearAddUserForm();
        });

        addUserBtn.addEventListener('click', () => {
            this.addNewUser();
        });

        // Manage Users
        const editUserModal = document.getElementById('editUserModal');
        const closeEditUserModalBtn = document.getElementById('closeEditUserModalBtn');
        const closeEditUserModalBtn2 = document.getElementById('closeEditUserModalBtn2');
        const saveEditUserBtn = document.getElementById('saveEditUserBtn');

        closeEditUserModalBtn.addEventListener('click', () => {
            editUserModal.classList.add('hidden');
        });

        closeEditUserModalBtn2.addEventListener('click', () => {
            editUserModal.classList.add('hidden');
        });

        closeEditUserModalBtn2.addEventListener('click', () => {
            editUserModal.classList.add('hidden');
        });

        saveEditUserBtn.addEventListener('click', () => {
            this.saveEditedUser();
        });

        // Create Task
        const taskDueDatePreset = document.getElementById('taskDueDatePreset');
        const taskDueDate = document.getElementById('taskDueDate');

        taskDueDatePreset.addEventListener('change', () => {
            this.setDueDateFromPreset(taskDueDatePreset.value, taskDueDate);
        });

        const createTaskBtn = document.getElementById('createTaskBtn');
        createTaskBtn.addEventListener('click', () => {
            this.createNewTask();
        });

        // Area Category Change - Auto-populate assignees
        document.querySelectorAll('.task-area-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', () => {
                this.updateTaskAssigneeList();
            });
        });

        // Overview Filters
        const overviewFilters = ['overviewFilterStatus', 'overviewFilterPriority', 'overviewFilterArea', 'overviewFilterUser', 'overviewFilterAssignedBy'];
        overviewFilters.forEach(filterId => {
            const filter = document.getElementById(filterId);
            if (filter) {
                filter.addEventListener('change', () => {
                    this.applyFiltersAndRefresh();
                });
            }
        });

        const adminTaskFilters = [
            'adminMyTaskStatusFilter',
            'adminMyTaskAssignedByFilter',
            'adminAssignedByMeStatusFilter',
            'adminAssignedByMeAssigneeFilter',
            'allTasksFilterStatus',
            'allTasksFilterPriority',
            'allTasksFilterAssignedBy',
            'allTasksFilterAssignedTo',
            'allTasksFilterDueDate',
            'allTasksFilterTitle'
        ];
        adminTaskFilters.forEach(filterId => {
            const filter = document.getElementById(filterId);
            if (filter) {
                filter.addEventListener('input', () => this.populateAdminDashboard());
                filter.addEventListener('change', () => this.populateAdminDashboard());
            }
        });

        // Task Card Click
        document.addEventListener('click', (e) => {
            const activeAdminView = document.getElementById('adminDashboardView')?.classList.contains('active');
            if (!activeAdminView) return;
            if (e.target.closest('.task-card')) {
                const taskCard = e.target.closest('.task-card');
                const taskId = taskCard.getAttribute('data-task-id');
                this.showTaskModal(taskId);
            }
        });

        // Logout
        const logoutBtn = document.getElementById('adminLogoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                this.showLoginView();
            });
        }
    }

    setupUserEvents() {
        // User tab navigation
        document.querySelectorAll('.user-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.getAttribute('data-user-tab');
                document.querySelectorAll('.user-tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.user-tab-content').forEach(t => t.classList.remove('active'));
                btn.classList.add('active');
                const target = document.getElementById(tabId);
                if (target) target.classList.add('active');
            });
        });

        // User Create Task
        const userTaskDueDatePreset = document.getElementById('userTaskDueDatePreset');
        const userTaskDueDate = document.getElementById('userTaskDueDate');
        const userCreateTaskBtn = document.getElementById('userCreateTaskBtn');

        if (userTaskDueDatePreset && userTaskDueDate) {
            userTaskDueDatePreset.addEventListener('change', () => {
                this.setDueDateFromPreset(userTaskDueDatePreset.value, userTaskDueDate);
            });
        }

        if (userCreateTaskBtn) {
            userCreateTaskBtn.addEventListener('click', () => {
                this.createNewTask('user');
            });
        }

        document.querySelectorAll('.user-task-area-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', () => {
                this.updateTaskAssigneeList('user');
            });
        });

        // Task Card Click
        document.addEventListener('click', (e) => {
            const activeUserView = document.getElementById('userDashboardView')?.classList.contains('active');
            if (!activeUserView) return;
            if (e.target.closest('.task-card')) {
                const taskCard = e.target.closest('.task-card');
                const taskId = taskCard.getAttribute('data-task-id');
                this.showTaskModalForUser(taskId);
            }
        });

        // Close modal
        const closeTaskModalBtn = document.getElementById('closeTaskModalBtn');
        const modalOverlay = document.getElementById('modalOverlay');
        
        if (closeTaskModalBtn) {
            closeTaskModalBtn.addEventListener('click', () => {
                document.getElementById('taskModal').classList.add('hidden');
            });
        }
        
        if (modalOverlay) {
            modalOverlay.addEventListener('click', () => {
                document.getElementById('taskModal').classList.add('hidden');
            });
        }

        // Logout
        const logoutBtn = document.getElementById('userLogoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                this.showLoginView();
            });
        }

        const userFilters = [
            'userMyTaskFilter',
            'userMyAssignedByFilter',
            'userAssignedByMeStatusFilter',
            'userAssignedByMeAssigneeFilter'
        ];
        userFilters.forEach(filterId => {
            const filter = document.getElementById(filterId);
            if (filter) {
                filter.addEventListener('change', () => {
                    this.populateUserDashboard();
                });
            }
        });
    }

    addNewUser() {
        const name = document.getElementById('newUserName').value.trim();
        const mobile = document.getElementById('newUserMobile').value.trim();
        const pin = document.getElementById('newUserPin').value.trim();
        const designation = document.getElementById('newUserDesignation').value.trim();
        const isCoAdmin = document.getElementById('newUserCoAdmin').checked;

        const workingAreas = Array.from(document.querySelectorAll('#newUserWorkingAreas .area-checkbox:checked'))
            .map(cb => cb.value);

        if (!name || !mobile || !pin || !designation) {
            alert('Please fill all required fields');
            return;
        }

        if (this.users.some(u => u.mobile === mobile)) {
            alert('Mobile number already exists');
            return;
        }

        const newUser = {
            id: 'user-' + Date.now(),
            name,
            mobile,
            pin,
            designation,
            workingAreas,
            isAdmin: false,
            isCoAdmin
        };

        this.users.push(newUser);
        this.saveToStorage();
        this.clearAddUserForm();
        document.getElementById('addUserForm').classList.add('hidden');
        alert('User added successfully');
        this.populateManageUsers();
    }

    clearAddUserForm() {
        document.getElementById('newUserName').value = '';
        document.getElementById('newUserMobile').value = '';
        document.getElementById('newUserPin').value = '';
        document.getElementById('newUserDesignation').value = '';
        document.getElementById('newUserCoAdmin').checked = false;
        document.querySelectorAll('#newUserWorkingAreas .area-checkbox').forEach(cb => cb.checked = false);
    }

    populateManageUsers() {
        const usersList = document.getElementById('usersList');
        const nonAdminUsers = this.users.filter(u => !u.isAdmin);

        if (nonAdminUsers.length === 0) {
            usersList.innerHTML = '<div class="empty-state"><p>No users found</p></div>';
            return;
        }

        usersList.innerHTML = nonAdminUsers.map(user => `
            <div class="user-card">
                <div class="user-details">
                    <div class="user-name">${this.getUserTagHtml(user.id)}</div>
                    <div class="user-mobile">${user.mobile}</div>
                    <div class="user-department">${user.designation}</div>
                    ${user.isCoAdmin ? '<div style="font-size: 0.75rem; background: #fef3c7; color: #92400e; padding: 0.25rem 0.5rem; border-radius: 4px; display: inline-block; margin-top: 0.25rem;">Co-Admin</div>' : ''}
                </div>
                <div class="user-actions">
                    <button class="btn btn-primary btn-sm" onclick="app.openEditUserModal('${user.id}')">Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="app.deleteUser('${user.id}')">Delete</button>
                </div>
            </div>
        `).join('');
    }

    openEditUserModal(userId) {
        const user = this.users.find(u => u.id === userId);
        if (!user) return;

        document.getElementById('editUserId').value = user.id;
        document.getElementById('editUserName').value = user.name;
        document.getElementById('editUserMobile').value = user.mobile;
        document.getElementById('editUserPin').value = user.pin;
        document.getElementById('editUserDesignation').value = user.designation;
        document.getElementById('editUserCoAdmin').checked = user.isCoAdmin;

        document.querySelectorAll('#editUserWorkingAreas .edit-area-checkbox').forEach(cb => {
            cb.checked = user.workingAreas.includes(cb.value);
        });

        document.getElementById('editUserModal').classList.remove('hidden');
    }

    saveEditedUser() {
        const userId = document.getElementById('editUserId').value;
        const user = this.users.find(u => u.id === userId);

        if (user) {
            user.name = document.getElementById('editUserName').value.trim();
            user.mobile = document.getElementById('editUserMobile').value.trim();
            user.pin = document.getElementById('editUserPin').value.trim();
            user.designation = document.getElementById('editUserDesignation').value.trim();
            user.isCoAdmin = document.getElementById('editUserCoAdmin').checked;
            user.workingAreas = Array.from(document.querySelectorAll('#editUserWorkingAreas .edit-area-checkbox:checked'))
                .map(cb => cb.value);

            this.saveToStorage();
            this.populateManageUsers();
            this.updateTaskAssigneeList();
            document.getElementById('editUserModal').classList.add('hidden');
            alert('User updated successfully');
        }
    }

    deleteUser(userId) {
        if (confirm('Are you sure you want to delete this user?')) {
            this.users = this.users.filter(u => u.id !== userId);
            this.tasks = this.tasks.map(t => ({
                ...t,
                assignees: t.assignees.filter(aid => aid !== userId)
            }));
            this.saveToStorage();
            this.populateManageUsers();
            alert('User deleted successfully');
        }
    }

    setDueDateFromPreset(preset, inputElement) {
        if (preset === '' || preset === 'manual') {
            inputElement.value = '';
            return;
        }

        const today = new Date();
        let daysToAdd = 0;

        switch (preset) {
            case 'today':
                daysToAdd = 0;
                break;
            case 'tomorrow':
                daysToAdd = 1;
                break;
            case '3days':
                daysToAdd = 3;
                break;
            case '7days':
                daysToAdd = 7;
                break;
            case '30days':
                daysToAdd = 30;
                break;
        }

        const dueDate = new Date(today);
        dueDate.setDate(dueDate.getDate() + daysToAdd);
        inputElement.value = dueDate.toISOString().split('T')[0];
    }

    updateTaskAssigneeList(scope = 'admin') {
        if (scope === 'user') {
            this.updateTaskAssigneeListForScope({
                areaSelector: '.user-task-area-checkbox',
                containerId: 'userTaskAssignees',
                assigneeClass: 'user-task-assignee-checkbox'
            });
            return;
        }

        this.updateTaskAssigneeListForScope({
            areaSelector: '.task-area-checkbox',
            containerId: 'taskAssignees',
            assigneeClass: 'task-assignee-checkbox'
        });
    }

    updateTaskAssigneeListForScope(config) {
        const selectedAssignees = Array.from(
            document.querySelectorAll(`#${config.containerId} .${config.assigneeClass}:checked`)
        ).map(cb => cb.value);

        const selectedAreas = Array.from(document.querySelectorAll(`${config.areaSelector}:checked`))
            .map(cb => cb.value);

        const container = document.getElementById(config.containerId);
        if (!container) {
            return;
        }

        const eligibleUsers = selectedAreas.length === 0
            ? this.users
            : this.users.filter(user =>
                selectedAreas.some(area => (user.workingAreas || []).includes(area))
            );

        if (eligibleUsers.length === 0) {
            container.innerHTML = '<p class="task-info">No users found for selected working site(s).</p>';
            return;
        }

        container.innerHTML = eligibleUsers.map(user => `
            <label class="checkbox-label">
                <input
                    type="checkbox"
                    value="${user.id}"
                    class="${config.assigneeClass}"
                    ${selectedAssignees.includes(user.id) ? 'checked' : ''}
                >
                ${user.name}
            </label>
        `).join('');
    }

    createNewTask(scope = 'admin') {
        const isUserScope = scope === 'user';
        const titleId = isUserScope ? 'userTaskTitle' : 'taskTitle';
        const descriptionId = isUserScope ? 'userTaskDescription' : 'taskDescription';
        const priorityId = isUserScope ? 'userTaskPriority' : 'taskPriority';
        const dueDateId = isUserScope ? 'userTaskDueDate' : 'taskDueDate';
        const imageId = isUserScope ? 'userTaskImage' : 'taskImage';
        const areaSelector = isUserScope ? '.user-task-area-checkbox:checked' : '.task-area-checkbox:checked';
        const assigneeSelector = isUserScope ? '.user-task-assignee-checkbox:checked' : '.task-assignee-checkbox:checked';

        const title = document.getElementById(titleId)?.value.trim() || '';
        const description = document.getElementById(descriptionId)?.value.trim() || '';
        const priority = document.getElementById(priorityId)?.value || 'Medium';
        const dueDate = document.getElementById(dueDateId)?.value || '';
        const imageInput = document.getElementById(imageId);

        const areaCategories = Array.from(document.querySelectorAll(areaSelector))
            .map(cb => cb.value);
        const assignees = Array.from(document.querySelectorAll(assigneeSelector))
            .map(cb => cb.value);

        if (!title || !description || !dueDate || assignees.length === 0) {
            alert('Please fill all required fields and select at least one user');
            return;
        }

        let taskImage = null;
        if (imageInput.files.length > 0) {
            const file = imageInput.files[0];
            const reader = new FileReader();
            reader.onload = (e) => {
                taskImage = e.target.result;
                this.saveTask(title, description, areaCategories, assignees, dueDate, priority, taskImage, scope);
            };
            reader.readAsDataURL(file);
        } else {
            this.saveTask(title, description, areaCategories, assignees, dueDate, priority, null, scope);
        }
    }

    saveTask(title, description, areaCategories, assignees, dueDate, priority, taskImage, scope = 'admin') {
        const newTask = {
            id: 'task-' + Date.now(),
            title,
            description,
            areaCategories,
            assignees,
            createdBy: this.currentUser.id,
            status: 'Pending',
            priority,
            dueDate,
            assignedDate: new Date().toISOString(),
            image: taskImage,
            history: []
        };

        this.tasks.push(newTask);
        this.saveToStorage();
        this.clearCreateTaskForm(scope);
        alert('Task created and assigned successfully');
        this.refreshCurrentDashboard();
    }

    clearCreateTaskForm(scope = 'admin') {
        const isUserScope = scope === 'user';
        const titleId = isUserScope ? 'userTaskTitle' : 'taskTitle';
        const descriptionId = isUserScope ? 'userTaskDescription' : 'taskDescription';
        const dueDateId = isUserScope ? 'userTaskDueDate' : 'taskDueDate';
        const dueDatePresetId = isUserScope ? 'userTaskDueDatePreset' : 'taskDueDatePreset';
        const priorityId = isUserScope ? 'userTaskPriority' : 'taskPriority';
        const imageId = isUserScope ? 'userTaskImage' : 'taskImage';
        const areaSelector = isUserScope ? '.user-task-area-checkbox' : '.task-area-checkbox';
        const assigneeSelector = isUserScope ? '.user-task-assignee-checkbox' : '.task-assignee-checkbox';

        document.getElementById(titleId).value = '';
        document.getElementById(descriptionId).value = '';
        document.getElementById(dueDateId).value = '';
        document.getElementById(dueDatePresetId).value = '';
        document.getElementById(priorityId).value = 'Medium';
        document.getElementById(imageId).value = '';
        document.querySelectorAll(areaSelector).forEach(cb => cb.checked = false);
        document.querySelectorAll(assigneeSelector).forEach(cb => cb.checked = false);
    }

    refreshCurrentDashboard() {
        if (!this.currentUser) return;

        if (this.currentUser.isAdmin || this.currentUser.isCoAdmin) {
            this.populateAdminDashboard();
        } else {
            this.populateUserDashboard();
            this.updateTaskAssigneeList('user');
        }
    }

    populateAdminDashboard() {
        this.populateOverview();
        this.populateManageUsers();
        this.updateTaskAssigneeList();
        this.populateAdminMyTasks();
        this.populateAdminAssignedByMeTasks();
        this.populateAdminAllTasksTable();
    }

    populateAdminMyTasks() {
        const statusFilter = document.getElementById('adminMyTaskStatusFilter')?.value || '';
        const assignedByFilter = document.getElementById('adminMyTaskAssignedByFilter')?.value || '';
        let tasks = this.tasks.filter(t => t.assignees.includes(this.currentUser.id) && t.createdBy !== this.currentUser.id);

        if (statusFilter) tasks = tasks.filter(t => t.status === statusFilter);
        if (assignedByFilter) tasks = tasks.filter(t => t.createdBy === assignedByFilter);

        const assignerIds = [...new Set(this.tasks
            .filter(t => t.assignees.includes(this.currentUser.id) && t.createdBy !== this.currentUser.id)
            .map(t => t.createdBy))];
        const assignedBySelect = document.getElementById('adminMyTaskAssignedByFilter');
        if (assignedBySelect) {
            assignedBySelect.innerHTML = '<option value="">All Assigned By</option>' +
                assignerIds.map(uid => `<option value="${uid}">${this.getUserName(uid)}</option>`).join('');
            assignedBySelect.value = assignedByFilter;
        }

        const container = document.getElementById('adminMyTasksList');
        if (!container) return;
        if (tasks.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No tasks assigned to you by others</p></div>';
            return;
        }

        container.innerHTML = tasks.map(task => `
            <div class="task-card ${task.priority.toLowerCase()}-priority" data-task-id="${task.id}">
                <div class="task-header">
                    <div class="task-title">${task.title}</div>
                    <span class="task-status ${task.status.toLowerCase().replace(' ', '-')}">${task.status}</span>
                </div>
                <div class="task-info">
                    <span class="task-priority ${task.priority.toLowerCase()}">${task.priority}</span>
                    <span>Due: ${new Date(task.dueDate).toLocaleDateString()}</span>
                </div>
                <div class="task-info"><strong>Assigned by:</strong> ${this.getUserTagHtml(task.createdBy)}</div>
            </div>
        `).join('');
    }

    populateAdminAssignedByMeTasks() {
        const statusFilter = document.getElementById('adminAssignedByMeStatusFilter')?.value || '';
        const assigneeFilter = document.getElementById('adminAssignedByMeAssigneeFilter')?.value || '';
        let tasks = this.tasks.filter(t => t.createdBy === this.currentUser.id);

        if (statusFilter) tasks = tasks.filter(t => t.status === statusFilter);
        if (assigneeFilter) tasks = tasks.filter(t => t.assignees.includes(assigneeFilter));

        const assigneeIds = [...new Set(this.tasks
            .filter(t => t.createdBy === this.currentUser.id)
            .flatMap(t => t.assignees))];
        const assigneeSelect = document.getElementById('adminAssignedByMeAssigneeFilter');
        if (assigneeSelect) {
            assigneeSelect.innerHTML = '<option value="">All Assignees</option>' +
                assigneeIds.map(uid => `<option value="${uid}">${this.getUserName(uid)}</option>`).join('');
            assigneeSelect.value = assigneeFilter;
        }

        const container = document.getElementById('adminAssignedByMeList');
        if (!container) return;
        if (tasks.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No tasks assigned by you</p></div>';
            return;
        }

        container.innerHTML = tasks.map(task => `
            <div class="task-card ${task.priority.toLowerCase()}-priority" data-task-id="${task.id}">
                <div class="task-header">
                    <div class="task-title">${task.title}</div>
                    <span class="task-status ${task.status.toLowerCase().replace(' ', '-')}">${task.status}</span>
                </div>
                <div class="task-info">
                    <span class="task-priority ${task.priority.toLowerCase()}">${task.priority}</span>
                    <span>Due: ${new Date(task.dueDate).toLocaleDateString()}</span>
                </div>
                <div class="task-info"><strong>Assignees:</strong> ${this.getUserTagsHtml(task.assignees)}</div>
            </div>
        `).join('');
    }

    populateAdminAllTasksTable() {
        const titleFilter = (document.getElementById('allTasksFilterTitle')?.value || '').trim().toLowerCase();
        const statusFilter = document.getElementById('allTasksFilterStatus')?.value || '';
        const priorityFilter = document.getElementById('allTasksFilterPriority')?.value || '';
        const assignedByFilter = document.getElementById('allTasksFilterAssignedBy')?.value || '';
        const assignedToFilter = document.getElementById('allTasksFilterAssignedTo')?.value || '';
        const dueDateFilter = document.getElementById('allTasksFilterDueDate')?.value || '';

        const assignedBySelect = document.getElementById('allTasksFilterAssignedBy');
        if (assignedBySelect) {
            assignedBySelect.innerHTML = '<option value="">All</option>' +
                this.users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
            assignedBySelect.value = assignedByFilter;
        }

        const assignedToSelect = document.getElementById('allTasksFilterAssignedTo');
        if (assignedToSelect) {
            assignedToSelect.innerHTML = '<option value="">All</option>' +
                this.users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
            assignedToSelect.value = assignedToFilter;
        }

        let tasks = this.tasks.slice();
        tasks = tasks.filter(task => {
            if (titleFilter && !task.title.toLowerCase().includes(titleFilter)) return false;
            if (statusFilter && task.status !== statusFilter) return false;
            if (priorityFilter && task.priority !== priorityFilter) return false;
            if (assignedByFilter && task.createdBy !== assignedByFilter) return false;
            if (assignedToFilter && !task.assignees.includes(assignedToFilter)) return false;
            if (dueDateFilter && task.dueDate !== dueDateFilter) return false;
            return true;
        });

        const body = document.getElementById('adminAllTasksTableBody');
        if (!body) return;
        if (tasks.length === 0) {
            body.innerHTML = '<tr><td colspan="6">No tasks found</td></tr>';
            return;
        }

        body.innerHTML = tasks.map(task => `
            <tr>
                <td>${task.title}</td>
                <td>${task.status}</td>
                <td>${task.priority}</td>
                <td>${this.getUserTagHtml(task.createdBy)}</td>
                <td>${this.getUserTagsHtml(task.assignees)}</td>
                <td>${new Date(task.dueDate).toLocaleDateString()}</td>
            </tr>
        `).join('');
    }

    populateOverview() {
        // Update statistics
        const totalUsers = this.users.filter(u => !u.isAdmin).length;
        const totalTasks = this.tasks.length;
        const completedTasks = this.tasks.filter(t => t.status === 'Completed').length;
        const pendingTasks = this.tasks.filter(t => t.status === 'Pending').length;
        const inProgressTasks = this.tasks.filter(t => t.status === 'In Progress').length;
        const onHoldTasks = this.tasks.filter(t => t.status === 'On Hold').length;

        document.getElementById('totalUsersCount').textContent = totalUsers;
        document.getElementById('totalTasksCount').textContent = totalTasks;
        document.getElementById('completedTasksCount').textContent = completedTasks;
        document.getElementById('pendingTasksCount').textContent = pendingTasks;
        document.getElementById('inProgressTasksCount').textContent = inProgressTasks;
        document.getElementById('onHoldTasksCount').textContent = onHoldTasks;

        // Update filter dropdowns
        const userFilter = document.getElementById('overviewFilterUser');
        if (userFilter) {
            userFilter.innerHTML = '<option value="">All Users</option>' + 
                this.users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
        }

        const assignedByFilter = document.getElementById('overviewFilterAssignedBy');
        if (assignedByFilter) {
            assignedByFilter.innerHTML = '<option value="">All Users</option>' +
                this.users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
        }

        // Apply filters and show tasks
        this.applyFiltersAndRefresh();

        // Create charts
        this.createStatusChart();
        this.createPriorityChart();
    }

    applyFiltersAndRefresh() {
        const statusFilter = document.getElementById('overviewFilterStatus').value;
        const priorityFilter = document.getElementById('overviewFilterPriority').value;
        const areaFilter = document.getElementById('overviewFilterArea').value;
        const userFilter = document.getElementById('overviewFilterUser').value;
        const assignedByFilter = document.getElementById('overviewFilterAssignedBy')?.value || '';

        this.filteredTasks = this.tasks.filter(task => {
            if (statusFilter && task.status !== statusFilter) return false;
            if (priorityFilter && task.priority !== priorityFilter) return false;
            if (areaFilter && !task.areaCategories.includes(areaFilter)) return false;
            if (userFilter && !task.assignees.includes(userFilter)) return false;
            if (assignedByFilter && task.createdBy !== assignedByFilter) return false;
            return true;
        });

        this.populateAdminRecentTasks();
        this.createStatusChart();
        this.createPriorityChart();
    }

    populateAdminRecentTasks() {
        const container = document.getElementById('adminRecentTasks');
        const tasks = this.filteredTasks.slice(0, 20);

        if (tasks.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No tasks found</p></div>';
            return;
        }

        container.innerHTML = tasks.map(task => {
            const assignedUsers = this.getUserTagsHtml(task.assignees);
            const assignedBy = this.getUserTagHtml(task.createdBy);

            return `
                <div class="task-card ${task.priority.toLowerCase()}-priority" data-task-id="${task.id}">
                    <div class="task-header">
                        <div class="task-title">${task.title}</div>
                        <span class="task-status ${task.status.toLowerCase().replace(' ', '-')}">${task.status}</span>
                    </div>
                    <div class="task-info">
                        <span class="task-priority ${task.priority.toLowerCase()}">${task.priority}</span>
                        <span>Due: ${new Date(task.dueDate).toLocaleDateString()}</span>
                    </div>
                    <div class="task-info"><strong>Assigned by:</strong> ${assignedBy}</div>
                    <div class="task-info"><strong>Assigned to:</strong> ${assignedUsers}</div>
                </div>
            `;
        }).join('');
    }

    createStatusChart() {
        const ctx = document.getElementById('statusChart');
        if (!ctx) return;

        const tasksByStatus = {
            'Pending': this.filteredTasks.filter(t => t.status === 'Pending').length,
            'In Progress': this.filteredTasks.filter(t => t.status === 'In Progress').length,
            'On Hold': this.filteredTasks.filter(t => t.status === 'On Hold').length,
            'Completed': this.filteredTasks.filter(t => t.status === 'Completed').length
        };

        if (this.charts.status) {
            this.charts.status.destroy();
        }

        this.charts.status = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(tasksByStatus),
                datasets: [{
                    data: Object.values(tasksByStatus),
                    backgroundColor: [
                        '#ef4444',
                        '#3b82f6',
                        '#f59e0b',
                        '#10b981'
                    ],
                    borderColor: '#ffffff',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        position: 'bottom'
                    }
                }
            }
        });
    }

    createPriorityChart() {
        const ctx = document.getElementById('priorityChart');
        if (!ctx) return;

        const tasksByPriority = {
            'High': this.filteredTasks.filter(t => t.priority === 'High').length,
            'Medium': this.filteredTasks.filter(t => t.priority === 'Medium').length,
            'Low': this.filteredTasks.filter(t => t.priority === 'Low').length
        };

        if (this.charts.priority) {
            this.charts.priority.destroy();
        }

        this.charts.priority = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(tasksByPriority),
                datasets: [{
                    label: 'Number of Tasks',
                    data: Object.values(tasksByPriority),
                    backgroundColor: [
                        '#ef4444',
                        '#f59e0b',
                        '#10b981'
                    ],
                    borderColor: [
                        '#dc2626',
                        '#d97706',
                        '#059669'
                    ],
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                indexAxis: 'y',
                plugins: {
                    legend: {
                        display: true
                    }
                },
                scales: {
                    x: {
                        beginAtZero: true
                    }
                }
            }
        });
    }

    showTaskModal(taskId) {
        const task = this.tasks.find(t => t.id === taskId);
        if (!task) return;

        const assignedUsers = this.getUserTagsHtml(task.assignees);
        const assignedBy = this.getUserTagHtml(task.createdBy);

        document.getElementById('modalTaskTitleText').textContent = task.title;
        document.getElementById('modalTaskDescription').textContent = task.description;
        document.getElementById('modalTaskAreaCategory').textContent = task.areaCategories.join(', ');
        document.getElementById('modalTaskAssignee').innerHTML = assignedUsers;
        document.getElementById('modalTaskAssignedBy').innerHTML = assignedBy;
        document.getElementById('modalTaskAssignedDate').textContent = new Date(task.assignedDate).toLocaleString();
        document.getElementById('modalTaskDueDate').textContent = new Date(task.dueDate).toLocaleDateString();
        document.getElementById('modalTaskPriority').textContent = task.priority;
        document.getElementById('modalTaskStatus').textContent = task.status;
        document.getElementById('statusRemark').value = '';
        document.getElementById('statusImage').value = '';
        this.renderTaskHistory(task);

        if (task.image) {
            document.getElementById('modalTaskImageField').classList.remove('hidden');
            document.getElementById('modalTaskImage').src = task.image;
        } else {
            document.getElementById('modalTaskImageField').classList.add('hidden');
        }

        const isAssignee = task.assignees.includes(this.currentUser.id);
        const statusSection = document.getElementById('statusUpdateSection');
        const statusButtons = document.getElementById('statusButtons');
        if (statusSection) {
            statusSection.classList.toggle('hidden', !isAssignee);
        }
        if (statusButtons) {
            statusButtons.innerHTML = isAssignee
                ? ['Pending', 'In Progress', 'On Hold', 'Completed'].map(status => `
                    <button class="btn btn-status ${task.status === status ? 'active' : ''}" 
                            onclick="app.updateTaskStatus('${task.id}', '${status}')">
                        ${status}
                    </button>
                `).join('')
                : '';
        }

        const adminActionSection = document.getElementById('adminTaskActionsSection');
        if (adminActionSection) {
            adminActionSection.classList.toggle('hidden', !(this.currentUser.isAdmin || this.currentUser.isCoAdmin));
        }

        document.getElementById('taskModal').classList.remove('hidden');
        this.selectedTaskId = taskId;
    }

    showTaskModalForUser(taskId) {
        const task = this.tasks.find(t => t.id === taskId && t.assignees.includes(this.currentUser.id));
        if (!task) return;

        const assignedUsers = this.getUserTagsHtml(task.assignees);
        const assignedBy = this.getUserTagHtml(task.createdBy);

        document.getElementById('modalTaskTitleText').textContent = task.title;
        document.getElementById('modalTaskDescription').textContent = task.description;
        document.getElementById('modalTaskAreaCategory').textContent = task.areaCategories.join(', ');
        document.getElementById('modalTaskAssignee').innerHTML = assignedUsers;
        document.getElementById('modalTaskAssignedBy').innerHTML = assignedBy;
        document.getElementById('modalTaskAssignedDate').textContent = new Date(task.assignedDate).toLocaleString();
        document.getElementById('modalTaskDueDate').textContent = new Date(task.dueDate).toLocaleDateString();
        document.getElementById('modalTaskPriority').textContent = task.priority;
        document.getElementById('modalTaskStatus').textContent = task.status;
        document.getElementById('statusRemark').value = '';
        document.getElementById('statusImage').value = '';
        this.renderTaskHistory(task);

        if (task.image) {
            document.getElementById('modalTaskImageField').classList.remove('hidden');
            document.getElementById('modalTaskImage').src = task.image;
        } else {
            document.getElementById('modalTaskImageField').classList.add('hidden');
        }

        // Show status update buttons
        const statusSection = document.getElementById('statusUpdateSection');
        if (statusSection) {
            statusSection.classList.remove('hidden');
        }
        const statusButtons = document.getElementById('statusButtons');
        statusButtons.innerHTML = ['Pending', 'In Progress', 'On Hold', 'Completed'].map(status => `
            <button class="btn btn-status ${task.status === status ? 'active' : ''}" 
                    onclick="app.updateTaskStatus('${task.id}', '${status}')">
                ${status}
            </button>
        `).join('');
        const adminActionSection = document.getElementById('adminTaskActionsSection');
        if (adminActionSection) {
            adminActionSection.classList.add('hidden');
        }

        document.getElementById('taskModal').classList.remove('hidden');
        this.selectedTaskId = taskId;
    }

    updateTaskStatus(taskId, status) {
        const task = this.tasks.find(t => t.id === taskId);
        if (!task) {
            return;
        }

        const canUpdate = task.assignees.includes(this.currentUser.id);
        if (!canUpdate) {
            alert('You can only update status for tasks assigned to you');
            return;
        }

        const remark = document.getElementById('statusRemark')?.value.trim() || '';
        const statusImageInput = document.getElementById('statusImage');

        if (!remark) {
            alert('Please add a remark for this status change');
            return;
        }

        if (!statusImageInput || statusImageInput.files.length === 0) {
            alert('Please attach an image for this status change');
            return;
        }

        const imageFile = statusImageInput.files[0];
        const reader = new FileReader();
        reader.onload = (e) => {
            task.status = status;
            if (!Array.isArray(task.history)) {
                task.history = [];
            }
            task.history.push({
                status,
                remark,
                image: e.target.result,
                changedBy: this.currentUser.id,
                changedAt: new Date().toISOString()
            });

            this.saveToStorage();
            alert('Task status updated successfully');
            if (this.currentUser.isAdmin || this.currentUser.isCoAdmin) {
                this.showTaskModal(taskId);
            } else {
                this.showTaskModalForUser(taskId);
            }
            this.refreshCurrentDashboard();
        };
        reader.readAsDataURL(imageFile);
    }

    renderTaskHistory(task) {
        const historyContainer = document.getElementById('statusHistoryList');
        if (!historyContainer) return;

        const history = Array.isArray(task.history) ? [...task.history].reverse() : [];
        if (history.length === 0) {
            historyContainer.innerHTML = '<div class="empty-state"><p>No status history yet</p></div>';
            return;
        }

        historyContainer.innerHTML = history.map(entry => {
            const assignedBy = this.getUserTagHtml(task.createdBy);
            const assignedTo = this.getUserTagsHtml(task.assignees);
            return `
                <div class="status-history-item">
                    <div class="task-info"><strong>Status:</strong> ${entry.status}</div>
                    <div class="task-info"><strong>Remark:</strong> ${entry.remark}</div>
                    <div class="task-info"><strong>Updated By:</strong> ${this.getUserTagHtml(entry.changedBy)}</div>
                    <div class="task-info"><strong>Updated At:</strong> ${new Date(entry.changedAt).toLocaleString()}</div>
                    <div class="task-info"><strong>Assigned by:</strong> ${assignedBy}</div>
                    <div class="task-info"><strong>Assigned to:</strong> ${assignedTo}</div>
                    ${entry.image ? `<img src="${entry.image}" alt="Status update evidence" class="task-image-preview">` : ''}
                </div>
            `;
        }).join('');
    }

    populateUserDashboard() {
        this.populateUserTaskList();
        this.populateAssignedByMeList();
        this.populateUserStatistics();
    }

    populateUserTaskList() {
        const statusFilter = document.getElementById('userMyTaskFilter')?.value || '';
        const assignedByFilter = document.getElementById('userMyAssignedByFilter')?.value || '';
        let tasks = this.tasks.filter(t =>
            t.assignees.includes(this.currentUser.id) && t.createdBy !== this.currentUser.id
        );

        if (statusFilter) {
            tasks = tasks.filter(t => t.status === statusFilter);
        }
        if (assignedByFilter) {
            tasks = tasks.filter(t => t.createdBy === assignedByFilter);
        }

        const assignedByFilterEl = document.getElementById('userMyAssignedByFilter');
        if (assignedByFilterEl) {
            const assignedByUserIds = [...new Set(this.tasks
                .filter(t => t.assignees.includes(this.currentUser.id) && t.createdBy !== this.currentUser.id)
                .map(t => t.createdBy))];
            assignedByFilterEl.innerHTML = '<option value="">All Assigned By</option>' +
                assignedByUserIds.map(uid => `<option value="${uid}">${this.getUserName(uid)}</option>`).join('');
            assignedByFilterEl.value = assignedByFilter;
        }

        const container = document.getElementById('userMyTasksList');
        if (tasks.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No tasks assigned to you by others</p></div>';
            return;
        }

        container.innerHTML = tasks.map(task => `
            <div class="task-card ${task.priority.toLowerCase()}-priority" data-task-id="${task.id}">
                <div class="task-header">
                    <div class="task-title">${task.title}</div>
                    <span class="task-status ${task.status.toLowerCase().replace(' ', '-')}">${task.status}</span>
                </div>
                <div class="task-info">
                    <span class="task-priority ${task.priority.toLowerCase()}">${task.priority}</span>
                    <span>Due: ${new Date(task.dueDate).toLocaleDateString()}</span>
                </div>
                <div class="task-info"><strong>Assigned by:</strong> ${this.getUserTagHtml(task.createdBy)}</div>
            </div>
        `).join('');
    }

    populateAssignedByMeList() {
        const statusFilter = document.getElementById('userAssignedByMeStatusFilter')?.value || '';
        const assigneeFilter = document.getElementById('userAssignedByMeAssigneeFilter')?.value || '';
        let tasks = this.tasks.filter(t => t.createdBy === this.currentUser.id);

        if (statusFilter) {
            tasks = tasks.filter(t => t.status === statusFilter);
        }
        if (assigneeFilter) {
            tasks = tasks.filter(t => t.assignees.includes(assigneeFilter));
        }

        const assigneeFilterEl = document.getElementById('userAssignedByMeAssigneeFilter');
        if (assigneeFilterEl) {
            const assigneeIds = [...new Set(this.tasks
                .filter(t => t.createdBy === this.currentUser.id)
                .flatMap(t => t.assignees))];
            assigneeFilterEl.innerHTML = '<option value="">All Assignees</option>' +
                assigneeIds.map(uid => `<option value="${uid}">${this.getUserName(uid)}</option>`).join('');
            assigneeFilterEl.value = assigneeFilter;
        }

        const container = document.getElementById('userAssignedByMeList');
        if (tasks.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No tasks assigned by you</p></div>';
            return;
        }

        container.innerHTML = tasks.map(task => `
            <div class="task-card ${task.priority.toLowerCase()}-priority" data-task-id="${task.id}">
                <div class="task-header">
                    <div class="task-title">${task.title}</div>
                    <span class="task-status ${task.status.toLowerCase().replace(' ', '-')}">${task.status}</span>
                </div>
                <div class="task-info">
                    <span class="task-priority ${task.priority.toLowerCase()}">${task.priority}</span>
                    <span>Due: ${new Date(task.dueDate).toLocaleDateString()}</span>
                </div>
                <div class="task-info"><strong>Assignees:</strong> ${this.getUserTagsHtml(task.assignees)}</div>
            </div>
        `).join('');
    }

    populateUserStatistics() {
        const myTasks = this.tasks.filter(t => t.assignees.includes(this.currentUser.id));
        const assignedByMe = this.tasks.filter(t => t.createdBy === this.currentUser.id);

        const stats = {
            myTotalTasksCount: myTasks.length,
            myCompletedTasksCount: myTasks.filter(t => t.status === 'Completed').length,
            myPendingTasksCount: myTasks.filter(t => t.status === 'Pending').length,
            myInProgressTasksCount: myTasks.filter(t => t.status === 'In Progress').length,
            myOnHoldTasksCount: myTasks.filter(t => t.status === 'On Hold').length,
            myAssignedByMeCount: assignedByMe.length
        };

        Object.entries(stats).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        });
    }

    setupAllEvents() {
        this.setupLoginEvents();
        this.setupAdminEvents();
        this.setupUserEvents();
        this.setupNotificationEvents();
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new TaskManagementApp();
    window.app.setupAllEvents();
});
