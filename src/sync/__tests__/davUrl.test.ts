/* eslint-disable import/first -- mocks must be declared before importing the module */
jest.mock('expo-auth-session', () => ({}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));
jest.mock('@/db/secure', () => ({ secureGet: async () => null, secureSet: async () => {}, secureDelete: async () => {} }));

import { nextcloudDavUrl } from '../providers';

describe('nextcloudDavUrl', () => {
  it('builds the WebDAV folder from the browser address', () => {
    expect(nextcloudDavUrl('https://ch.example.link/nextcloud/', 'admin')).toBe('https://ch.example.link/nextcloud/remote.php/dav/files/admin/Dhan/');
    expect(nextcloudDavUrl('https://cloud.example.com', 'ravi')).toBe('https://cloud.example.com/remote.php/dav/files/ravi/Dhan/');
  });
  it('strips Files-app paths copied from the browser', () => {
    expect(nextcloudDavUrl('https://cloud.example.com/index.php/apps/files/?dir=/', 'a b')).toBe('https://cloud.example.com/remote.php/dav/files/a%20b/Dhan/');
    expect(nextcloudDavUrl('https://cloud.example.com/apps/files/', 'ravi')).toBe('https://cloud.example.com/remote.php/dav/files/ravi/Dhan/');
  });
});
