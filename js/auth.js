/* ==========================================================================
   SmartFreight — server-backed authentication and role guards
   Passwords are hashed with scrypt on the local server and sessions use
   HttpOnly cookies. This remains a local app, not a public production service.
   ========================================================================== */
(function (SF) {
  'use strict';

  const roleHome = (role) => `${SF.basePath()}${role}/dashboard.html`;

  const Auth = {
    roleHome,

    async login(email, password, remember) {
      try {
        const res = await SF.Api.login(email, password, remember);
        SF.Store.setCurrentUser(res.user);
        return { ok: true, user: res.user };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to sign in.' };
      }
    },

    async register(data) {
      try {
        const res = await SF.Api.register(data);
        SF.Store.setCurrentUser(res.user);
        return { ok: true, user: res.user };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to create the account.' };
      }
    },

    async adminSetup(data) {
      try {
        const res = await SF.Api.adminSetup(data);
        SF.Store.setCurrentUser(res.user);
        return { ok: true, user: res.user };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to create the administrator account.' };
      }
    },

    async updateProfile(patch) {
      try {
        const res = await SF.Api.updateProfile(patch);
        SF.Store.applyLocal('users', res.user.id, res.user);
        SF.Store.setCurrentUser(res.user);
        return { ok: true, user: res.user };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to save the profile.' };
      }
    },

    async changePassword(currentPassword, newPassword) {
      try {
        await SF.Api.changePassword(currentPassword, newPassword);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to change the password.' };
      }
    },

    async logout(message) {
      try { await SF.Api.flush(); } catch (err) { /* queued changes keep the local view */ }
      try { await SF.Api.logout(); } catch (err) { /* still clear the local view */ }
      SF.Store.setCurrentUser(null);
      const target = `${SF.basePath()}login.html`;
      location.href = message ? `${target}?msg=${encodeURIComponent(message)}` : target;
    },

    current() { return SF.Store.currentUser(); },

    /**
     * Called at the top of every dashboard page after the server bootstrap
     * has loaded. Redirects unauthenticated or wrong-role visitors.
     */
    guard(role) {
      const user = this.current();
      if (!user) {
        const next = encodeURIComponent(location.pathname.split('/').slice(-2).join('/') + location.search);
        location.replace(`${SF.basePath()}login.html?next=${next}`);
        return null;
      }
      if (role && user.role !== role) {
        location.replace(roleHome(user.role) + '?notice=' + encodeURIComponent(`That page is only available to ${SF.ROLES[role].label.toLowerCase()} accounts.`));
        return null;
      }
      return user;
    },

    requireRole(role) {
      const user = this.current();
      return !!user && user.role === role;
    },

    noticeFromQuery() {
      const notice = SF.param('notice') || SF.param('msg');
      if (notice) {
        setTimeout(() => SF.toast('SmartFreight', notice, 'info'), 350);
        const url = new URL(location.href);
        url.searchParams.delete('notice');
        url.searchParams.delete('msg');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    }
  };

  SF.Auth = Auth;
})(window.SF);
