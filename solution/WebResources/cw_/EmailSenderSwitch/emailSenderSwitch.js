/*
 * Email Sender Switch for Dynamics 365 Customer Engagement
 * https://github.com/cweiner20/d365-email-sender-switch
 * MIT License. Copyright (c) 2026 Chad Weiner.
 *
 * Lets an agent switch the email From field between their own mailbox and a
 * shared queue mailbox with one toggle (column cw_sendfromsharedmailbox).
 *
 * Register on the Email main form:
 *   OnLoad                              ChadW.EmailSender.onLoad          (pass execution context)
 *   OnChange of cw_sendfromsharedmailbox ChadW.EmailSender.onToggleChange  (pass execution context)
 *
 * Which queue is used:
 *   1. The newest active queue the regarding Case sits in, if that queue has an email address.
 *   2. Otherwise the queue named in environment variable cw_EmailSenderSwitch_DefaultQueue
 *      (its email address, exact name, or GUID).
 *   3. Otherwise none: From stays on the user and a notice explains why.
 *
 * On load, only NEW draft emails regarding a Case default to the shared mailbox.
 * Everything else (Sales emails, saved drafts, sent emails) is left as it is.
 */
var ChadW = window.ChadW || {};
window.ChadW = ChadW;

ChadW.EmailSender = (function () {
    "use strict";

    var TOGGLE = "cw_sendfromsharedmailbox";
    var ENV_VAR = "cw_EmailSenderSwitch_DefaultQueue";
    var NOTICE_ID = "cw_emailsenderswitch_notice";
    var FORM_CREATE = 1;
    // Console logging is off unless a user turns it on in their own browser (F12 console):
    //   localStorage.setItem("ChadW.EmailSender.debug", "true")
    var DEBUG = (function () {
        try {
            return window.localStorage.getItem("ChadW.EmailSender.debug") === "true";
        } catch (e) {
            return false;
        }
    }());

    // Per-form cache of the resolved queue, keyed by the regarding Case id.
    var cache = { key: null, promise: null };

    function log() {
        if (DEBUG && window.console) {
            console.log.apply(console, ["[ChadW.EmailSender]"].concat([].slice.call(arguments)));
        }
    }

    function cleanId(id) {
        return (id || "").replace(/[{}]/g, "").toLowerCase();
    }

    function odataString(text) {
        return "'" + String(text).replace(/'/g, "''") + "'";
    }

    function isGuid(text) {
        return /^\{?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}?$/i.test(text);
    }

    function getRegardingCase(formContext) {
        var attr = formContext.getAttribute("regardingobjectid");
        var value = attr ? attr.getValue() : null;
        return value && value.length && value[0].entityType === "incident" ? value[0] : null;
    }

    function isDraft(formContext) {
        var state = formContext.getAttribute("statecode");
        return !state || state.getValue() === null || state.getValue() === 0;
    }

    function setFrom(formContext, id, name, entityType) {
        var from = formContext.getAttribute("from");
        if (!from) {
            log("The from field is not on this form.");
            return;
        }
        from.setValue([{ id: cleanId(id), name: name, entityType: entityType }]);
    }

    function setFromCurrentUser(formContext) {
        var user = Xrm.Utility.getGlobalContext().userSettings;
        setFrom(formContext, user.userId, user.userName, "systemuser");
        log("From set to the current user", user.userName);
    }

    function notify(formContext, message) {
        formContext.ui.setFormNotification(message, "WARNING", NOTICE_ID);
    }

    function clearNotice(formContext) {
        formContext.ui.clearFormNotification(NOTICE_ID);
    }

    // 1. Newest active queue item for the Case whose queue has an email address.
    function queueFromCase(caseId) {
        if (!caseId) {
            return Promise.resolve(null);
        }
        var query = "?$select=enteredon" +
            "&$filter=_objectid_value eq " + cleanId(caseId) + " and statecode eq 0" +
            "&$expand=queueid($select=queueid,name,emailaddress)" +
            "&$orderby=enteredon desc";
        return Xrm.WebApi.retrieveMultipleRecords("queueitem", query).then(function (result) {
            for (var i = 0; i < result.entities.length; i++) {
                var queue = result.entities[i].queueid;
                if (queue && queue.emailaddress) {
                    log("Using the Case's queue", queue.name);
                    return { id: queue.queueid, name: queue.name };
                }
            }
            log("The Case is not in a queue with an email address.");
            return null;
        });
    }

    // 2. The queue named in the environment variable (current value, else default value).
    function queueFromEnvironmentVariable() {
        var query = "?$select=defaultvalue&$filter=schemaname eq " + odataString(ENV_VAR) +
            "&$expand=environmentvariabledefinition_environmentvariablevalue($select=value)";
        return Xrm.WebApi.retrieveMultipleRecords("environmentvariabledefinition", query).then(function (result) {
            if (!result.entities.length) {
                log("Environment variable not found", ENV_VAR);
                return null;
            }
            var def = result.entities[0];
            var values = def.environmentvariabledefinition_environmentvariablevalue || [];
            var setting = ((values.length && values[0].value) || def.defaultvalue || "").trim();
            if (!setting) {
                log("Environment variable has no value.");
                return null;
            }
            var filter = isGuid(setting) ? "queueid eq " + cleanId(setting)
                : setting.indexOf("@") > -1 ? "emailaddress eq " + odataString(setting)
                : "name eq " + odataString(setting);
            return Xrm.WebApi.retrieveMultipleRecords("queue", "?$select=queueid,name&$top=1&$filter=" + filter)
                .then(function (queues) {
                    if (!queues.entities.length) {
                        log("No queue matches the environment variable value", setting);
                        return null;
                    }
                    log("Using the default queue", queues.entities[0].name);
                    return { id: queues.entities[0].queueid, name: queues.entities[0].name };
                });
        });
    }

    function resolveQueue(formContext) {
        var regardingCase = getRegardingCase(formContext);
        var key = regardingCase ? cleanId(regardingCase.id) : "none";
        if (cache.key !== key || !cache.promise) {
            cache.key = key;
            cache.promise = queueFromCase(regardingCase && regardingCase.id).then(function (queue) {
                return queue || queueFromEnvironmentVariable();
            }).catch(function (error) {
                cache.promise = null; // try again on the next toggle
                log("Queue lookup failed", error && error.message);
                return null;
            });
        }
        return cache.promise;
    }

    function useSharedMailbox(formContext) {
        var toggle = formContext.getAttribute(TOGGLE);
        return resolveQueue(formContext).then(function (queue) {
            if (queue) {
                clearNotice(formContext);
                setFrom(formContext, queue.id, queue.name, "queue");
                return true;
            }
            if (toggle) {
                toggle.setValue(false);
            }
            setFromCurrentUser(formContext);
            notify(formContext, "No shared mailbox was found for this email, so it will be sent from your mailbox. " +
                "Ask your administrator to set the Email Sender Switch default queue.");
            return false;
        });
    }

    // OnLoad: new draft emails regarding a Case default to the shared mailbox.
    function onLoad(executionContext) {
        var formContext = executionContext.getFormContext();
        if (formContext.ui.getFormType() !== FORM_CREATE || !isDraft(formContext)) {
            log("Not a new draft; leaving the sender as it is.");
            return;
        }
        if (!getRegardingCase(formContext)) {
            log("Not regarding a Case; leaving the sender as it is.");
            return;
        }
        var toggle = formContext.getAttribute(TOGGLE);
        if (!toggle) {
            log("The " + TOGGLE + " column is not on this form.");
            return;
        }
        toggle.setValue(true);
        return useSharedMailbox(formContext);
    }

    // OnChange of the toggle: Yes = shared mailbox queue, No = the signed-in user.
    function onToggleChange(executionContext) {
        var formContext = executionContext.getFormContext();
        var toggle = formContext.getAttribute(TOGGLE);
        if (toggle && toggle.getValue() === true) {
            return useSharedMailbox(formContext);
        }
        clearNotice(formContext);
        setFromCurrentUser(formContext);
    }

    return {
        onLoad: onLoad,
        onToggleChange: onToggleChange
    };
}());
