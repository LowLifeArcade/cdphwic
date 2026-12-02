import {shipmentFeatureDefaults, reportFeatureDefaults, documentationExtensionFeatureDefaults} from './shared/featureFlags';
import {appearanceInitScript} from './shared/appearance';
// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
    runtimeConfig: {public: {...shipmentFeatureDefaults, ...reportFeatureDefaults, ...documentationExtensionFeatureDefaults}},
    compatibilityDate: '2026-10-07',
    app: {head: {script: [{innerHTML: appearanceInitScript, tagPosition:'head', tagPriority:'critical'}]}},
    devtools: { enabled: true },
    css: ['~/assets/css/main.css'],
    nitro: {
        preset: 'cloudflare_module',
        experimental: {
            database: true,
        },
        devDatabase: {
            default: {
                connector: 'cloudflare-d1',
                options: { bindingName: 'CDPHWIC' },
            },
        },
        database: {
            default: {
                connector: 'cloudflare-d1',
                options: { bindingName: 'CDPHWIC' },
            },
        },
        cloudflare: {
            deployConfig: false,
            nodeCompat: true,
        },
        typescript: {
            tsConfig: {
                compilerOptions: {
                    types: ['@cloudflare/workers-types'],
                },
            },
        },
    },
    modules: ['nitro-cloudflare-dev'],
});
