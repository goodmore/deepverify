import Dexie from 'https://cdn.jsdelivr.net/npm/dexie@4.0.8/+esm';

class DeepVerifyDatabase extends Dexie {
    constructor() {
        super('DeepVerifyDB');
        this.version(1).stores({
            searchHistory: '++id, query, timestamp',
            verifications: '++id, title, status, createdAt, updatedAt',
            apiKeys: '++id, provider, key, createdAt',
            settings: 'key, value',
            searchResults: '++id, queryId, url, title, snippet, timestamp'
        });
    }

    async addSearchHistory(query) {
        return this.searchHistory.add({
            query,
            timestamp: new Date()
        });
    }

    async getSearchHistory(limit = 50) {
        return this.searchHistory
            .orderBy('timestamp')
            .reverse()
            .limit(limit)
            .toArray();
    }

    async clearSearchHistory() {
        return this.searchHistory.clear();
    }

    async addVerification(data) {
        const now = new Date();
        return this.verifications.add({
            ...data,
            createdAt: now,
            updatedAt: now
        });
    }

    async getVerifications(limit = 100) {
        return this.verifications
            .orderBy('createdAt')
            .reverse()
            .limit(limit)
            .toArray();
    }

    async updateVerification(id, updates) {
        return this.verifications.update(id, {
            ...updates,
            updatedAt: new Date()
        });
    }

    async deleteVerification(id) {
        return this.verifications.delete(id);
    }

    async saveApiKey(provider, key) {
        const existing = await this.apiKeys
            .where('provider')
            .equals(provider)
            .first();
        
        if (existing) {
            return this.apiKeys.update(existing.id, {
                key,
                updatedAt: new Date()
            });
        }
        
        return this.apiKeys.add({
            provider,
            key,
            createdAt: new Date()
        });
    }

    async getApiKey(provider) {
        const keyData = await this.apiKeys
            .where('provider')
            .equals(provider)
            .first();
        return keyData ? keyData.key : null;
    }

    async getAllApiKeys() {
        return this.apiKeys.toArray();
    }

    async deleteApiKey(provider) {
        const keyData = await this.apiKeys
            .where('provider')
            .equals(provider)
            .first();
        if (keyData) {
            return this.apiKeys.delete(keyData.id);
        }
    }

    async saveSetting(key, value) {
        const existing = await this.settings
            .where('key')
            .equals(key)
            .first();
        
        if (existing) {
            return this.settings.put({
                key,
                value,
                updatedAt: new Date()
            });
        }
        
        return this.settings.add({
            key,
            value,
            createdAt: new Date(),
            updatedAt: new Date()
        });
    }

    async getSetting(key, defaultValue = null) {
        const setting = await this.settings
            .where('key')
            .equals(key)
            .first();
        return setting ? setting.value : defaultValue;
    }

    async getAllSettings() {
        return this.settings.toArray();
    }

    async saveSearchResults(queryId, results) {
        const now = new Date();
        const inserts = results.map(result => ({
            queryId,
            url: result.url || result.link,
            title: result.name || result.title,
            snippet: result.snippet || result.description,
            summary: result.summary,
            timestamp: now
        }));
        return this.searchResults.bulkAdd(inserts);
    }

    async getSearchResults(queryId) {
        return this.searchResults
            .where('queryId')
            .equals(queryId)
            .toArray();
    }

    async exportDatabase() {
        const data = {
            searchHistory: await this.searchHistory.toArray(),
            verifications: await this.verifications.toArray(),
            apiKeys: await this.apiKeys.toArray(),
            settings: await this.settings.toArray(),
            searchResults: await this.searchResults.toArray(),
            exportDate: new Date().toISOString()
        };
        return JSON.stringify(data, null, 2);
    }

    async importDatabase(jsonData) {
        const data = JSON.parse(jsonData);
        
        if (data.searchHistory) {
            await this.searchHistory.bulkPut(data.searchHistory);
        }
        if (data.verifications) {
            await this.verifications.bulkPut(data.verifications);
        }
        if (data.apiKeys) {
            await this.apiKeys.bulkPut(data.apiKeys);
        }
        if (data.settings) {
            await this.settings.bulkPut(data.settings);
        }
        if (data.searchResults) {
            await this.searchResults.bulkPut(data.searchResults);
        }
        
        return true;
    }

    async clearDatabase() {
        await this.searchHistory.clear();
        await this.verifications.clear();
        await this.apiKeys.clear();
        await this.settings.clear();
        await this.searchResults.clear();
        return true;
    }

    async getDatabaseStats() {
        return {
            searchHistoryCount: await this.searchHistory.count(),
            verificationsCount: await this.verifications.count(),
            apiKeysCount: await this.apiKeys.count(),
            settingsCount: await this.settings.count(),
            searchResultsCount: await this.searchResults.count()
        };
    }
}

const db = new DeepVerifyDatabase();

export default db;