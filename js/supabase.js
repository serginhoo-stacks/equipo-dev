/*
 * SmartInspect AI: inicialização central do Supabase
 *
 * IMPORTANTE:
 * - Carregue @supabase/supabase-js v2 antes deste arquivo.
 * - Este arquivo deve ser carregado uma única vez por página.
 * - O cliente fica disponível em window.banco.
 * - Nunca coloque uma service_role key neste arquivo.
 */

(() => {
    "use strict";

    // Endereço oficial. Todo link enviado por e-mail sai daqui, nunca da página aberta.
    window.SMARTINSPECT_SITE_URL = "https://www.smartinspect.com.br";
    // Mude junto com a data dos termos e da política de privacidade.
    window.SMARTINSPECT_TERMS_VERSION = "2026-12-16";

    const SUPABASE_URL = "https://zuvvaggooddpblqhgsdb.supabase.co";

    const SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_A1D2QDRqfVOU24huakpyPg_WGWYTXeQ";

    // Evita inicialização duplicada.
    if (
        window.banco?.auth &&
        typeof window.banco.from === "function"
    ) {
        console.info(
            "[SmartInspect] Cliente Supabase já inicializado."
        );
        return;
    }

    // Verifica se a biblioteca Supabase foi carregada.
    if (
        !window.supabase ||
        typeof window.supabase.createClient !== "function"
    ) {
        console.error(
            "[SmartInspect] Supabase JS não foi carregado. " +
            "Verifique a ordem dos scripts."
        );

        window.banco = null;

        window.smartInspectSupabaseError =
            new Error("Biblioteca Supabase JS não carregada.");

        return;
    }

    try {
        // Verifica se o localStorage está disponível.
        const storage = window.localStorage;

        const storageTestKey = "__smartinspect_storage_test__";

        storage.setItem(storageTestKey, "1");
        storage.removeItem(storageTestKey);

        // "Manter sessão iniciada" desmarcado: a sessão some ao fechar o navegador.
        const temporaryKey = "smartinspect:sessao-temporaria";
        const isTemporary = () => storage.getItem(temporaryKey) === "1";
        const sessionStore = {
            getItem: (key) => window.sessionStorage.getItem(key) ?? (isTemporary() ? null : storage.getItem(key)),
            setItem: (key, value) => {
                const [target, other] = isTemporary() ? [window.sessionStorage, storage] : [storage, window.sessionStorage];
                target.setItem(key, value);
                other.removeItem(key);
            },
            removeItem: (key) => { storage.removeItem(key); window.sessionStorage.removeItem(key); }
        };
        window.smartInspectManterSessao = (keep) => {
            if (keep) storage.removeItem(temporaryKey);
            else storage.setItem(temporaryKey, "1");
        };

        // Inicializa o cliente Supabase.
        // IMPORTANTE: window.banco é utilizado pelos dois HTMLs.
        window.banco = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY,
            {
                auth: {
                    storage: sessionStore,
                    autoRefreshToken: true,
                    persistSession: true,
                    detectSessionInUrl: false
                }
            }
        );

        // Cliente só para a entrada com o Google. No modo PKCE, o endereço de volta traz
        // um código que só vale no navegador que começou o login.
        window.smartInspectClienteGoogle = () => window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY,
            {
                auth: {
                    storage: sessionStore,
                    autoRefreshToken: false,
                    persistSession: true,
                    detectSessionInUrl: false,
                    flowType: "pkce"
                }
            }
        );

        // Confirma a inicialização.
        window.smartInspectSupabaseReady = true;

        window.smartInspectSupabaseError = null;

        console.info(
            "[SmartInspect] Cliente Supabase inicializado em window.banco."
        );

    } catch (error) {

        window.banco = null;

        window.smartInspectSupabaseReady = false;

        window.smartInspectSupabaseError = error;

        console.error(
            "[SmartInspect] Falha ao inicializar o Supabase:",
            error
        );
    }

})();
