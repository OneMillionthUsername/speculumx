// ===========================================
// EINFACHES & ROBUSTES PAGE INITIALISIERUNGSSYSTEM
// ===========================================

// Do NOT statically import the TinyMCE editor or AI assistant here.
// They should only be loaded on the Create page to avoid loading large
// modules (and accidental server-side imports) on every page.
let initializeBlogEditor = null;
import { initializeAdminSystem, addAdminMenuItemToNavbar, initializeAdminDelegation } from './admin.js';
import { isAdminFromServer, getAssetVersion } from './config.js';
import { initializeCommonDelegation, showElement, hideElement, initializeBlogPostForm, reopenCurrentPage } from './common.js';

// Admin- und Kommentar-Funktionen bleiben optional (typeof checks)
// da sie aus separaten Modulen kommen können

// Globale Initialisierung - einmalig beim DOM-Ready
document.addEventListener('DOMContentLoaded', async function() {
  try {
    // 1. Admin-System immer initialisieren, damit Admin-UI nach Reload/Navigations persistiert
    if (typeof initializeAdminSystem === 'function') {
      await initializeAdminSystem();
    }

    // 2. Admin-Menü hinzufügen (bei jedem Load; Funktion ist idempotent)
    if (typeof addAdminMenuItemToNavbar === 'function') {
      addAdminMenuItemToNavbar();
    }

    // 3. Initialize common delegation (data-action handlers)
    if (typeof initializeCommonDelegation === 'function') {
      initializeCommonDelegation();
    }
    // Initialize admin delegation
    if (typeof initializeAdminDelegation === 'function') {
      initializeAdminDelegation();
    }

    // Close hamburger menu on outside click
    const menuToggle = document.getElementById('menu-toggle');
    if (menuToggle) {
      document.addEventListener('click', function(e) {
        if (menuToggle.checked && !e.target.closest('.navbar')) {
          menuToggle.checked = false;
        }
      });
    }

    if (document.getElementById('card-form')) {
      (await import('./card-form.js')).initializeCardForm();
    }

    // 4. Seiten-spezifische Initialisierung
    await initializeCurrentPage();

  } catch (error) {
    console.error('Fehler bei der globalen Initialisierung:', error);
  }
});

// Seiten-spezifische Initialisierung
async function initializeCurrentPage() {
  const currentPage = getCurrentPageType();

  try {
    switch(currentPage) {
      case 'create':
        await initializeCreatePage();
        break;
      case 'index':
        await initializeIndexPage();
        break;
      case 'archiv':
        await initializeArchivePage();
        break;
      case 'list_posts':
        await initializeRecentPostsPage();
        break;
      case 'most_read':
        await initializeMostReadPostsPage();
        break;
      case 'read_post':
        await initializeReadPostPage();
        break;
      case 'about':
        // About-Seite - normalerweise keine spezielle Initialisierung nötig
        break;
      default:
        // default: no-op
    }
  } catch (error) {
    console.error(`Fehler bei ${currentPage} Initialisierung:`, error);
  }
}

// Hilfsfunktion: Aktuelle Seite ermitteln
function getCurrentPageType() {
  const path = window.location.pathname;
  const page = path.split('/').pop().replace('.html', '').replace('.ejs', '');

  // Exakte Übereinstimmungen mit tatsächlichen Dateinamen
  if (path === '/' || page === '') return 'index';
  if (page === 'createPost' || /^\/createPost\//.test(path) || /^\/blogpost\/update\/\d+(?:\/)?$/.test(path)) return 'create';
  if (page === 'archiv') return 'archiv';
  if (page === 'listCurrentPosts') return 'list_posts';
  if (page === 'mostReadPosts' || path === '/blogpost/most-read' || path.endsWith('/most-read')) return 'most_read';
  if (page === 'readPost' || /^\/blogpost\/(id\/\d+|\d+|[^\/]+)$/.test(path)) return 'read_post';
  if (page === 'about') return 'about';
  if (path === '/posts') return 'list_posts';

  // Fallback für unbekannte Seiten
  return 'index';
}

// ===========================================
// VEREINFACHTE SEITEN-INITIALISIERUNGEN
// ===========================================

// Create Page - vereinfacht
async function initializeCreatePage() {

  try {
    // Opened from another app or site: the browser withheld the login cookie, so ask once more from here
    if (document.getElementById('admin-required')?.dataset.recheckLogin === 'true') {
      reopenCurrentPage();
      return;
    }

    // Dynamically import editor + AI assistant only on create page
    if (!initializeBlogEditor) {
      try {
  const v = (typeof getAssetVersion === 'function' && getAssetVersion()) || 'v1';
  const mod = await import(`./tinymce/tinymce-editor.js?v=${encodeURIComponent(v)}`);
        // Use only the high-level initializer to ensure admin gating and full wiring
        if (typeof mod.initializeBlogEditor === 'function') {
          initializeBlogEditor = mod.initializeBlogEditor;
        } else {
          console.error('TinyMCE-Modul exportiert keine initializeBlogEditor()-Funktion. Editor-Initialisierung wird übersprungen.');
          initializeBlogEditor = async () => {};
        }
      } catch (err) {
        console.error('Fehler beim Laden des TinyMCE-Moduls:', err);
      }
    }

    // Admin-Status prüfen und UI anpassen FIRST
    // Use the safe server-injected flag if available. Do NOT rely on any injected secrets.
    const isAdmin = (typeof isAdminFromServer === 'function') ? !!isAdminFromServer() : false;
    if (!isAdmin) {
      hideElement('create-content');
      showElement('admin-required');
      return;  // Exit early if not admin
    }

    showElement('create-content');
    hideElement('admin-required');

    // IMPORTANT: Load AI assistant BEFORE tinymce-editor to ensure action registration
    // happens before click handlers are attached
    try {
      const aiMod = await import('./ai-assistant/ai-assistant.js');
      if (aiMod && typeof aiMod.initAiAssistant === 'function') {
        aiMod.initAiAssistant();
      }
    } catch (err) {
      console.error('Fehler beim Laden des AI-Assistant-Moduls:', err);
    }

    // NOW initialize TinyMCE editor (which attaches click handlers to already-registered actions)
    if (typeof initializeBlogEditor === 'function') {
      await initializeBlogEditor();
    }

    // Blogpost-Formular-Submit-Handler aktivieren
    if (typeof initializeBlogPostForm === 'function') {
      initializeBlogPostForm();
    }

  } catch (error) {
    console.error('Create Page Initialisierung fehlgeschlagen:', error);
  }
}

// Index Page - vereinfacht
async function initializeIndexPage() {
  // Cards pagination is now server-side
}

// Archiv Page - vereinfacht
async function initializeArchivePage() {
  // SSR-only: no client-side fetching required.
}

// Recent Posts - vereinfacht
async function initializeRecentPostsPage() {
  // SSR-only: no client-side fetching required.
}

// Most Read Posts - vereinfacht
async function initializeMostReadPostsPage() {
  // SSR-only: no client-side fetching required.
}

// Read Post Page - vereinfacht
async function initializeReadPostPage() {
  try {
    // Auto-dismiss server-rendered comment status alerts (from ?comment=ok/error redirect)
    const commentAlert = document.querySelector('#comments-section .alert');
    if (commentAlert) {
      setTimeout(() => {
        commentAlert.style.transition = 'opacity 0.4s ease, transform 0.4s ease, max-height 0.4s ease';
        commentAlert.style.opacity = '0';
        commentAlert.style.transform = 'translateX(30px)';
        setTimeout(() => {
          if (commentAlert.parentElement) commentAlert.remove();
        }, 400);
      }, 4000);
    }

  } catch (error) {
    console.error('Read Post Page Initialisierung fehlgeschlagen:', error);
  }
}

// Export the initializers so other modules/importers can use them directly
export {
  initializeCreatePage,
  initializeIndexPage,
  initializeArchivePage,
  initializeRecentPostsPage,
  initializeMostReadPostsPage,
  initializeReadPostPage,
  initializeCurrentPage as initializePage,
  getCurrentPageType,
};
