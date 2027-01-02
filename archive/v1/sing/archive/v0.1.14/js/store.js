// Store: settings, the tries log and notes in localStorage (keys start athsing_, lesson H8); first and best takes in IndexedDB. Device only.
(function () {
  'use strict';
  var P = 'athsing_', S = window.Store = {};
  S.get = function (k, d) { try { var v = localStorage.getItem(P + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  S.set = function (k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { Sing.err('Store', e); return false; } };
  S.erase = function () {
    Object.keys(localStorage).filter(function (k) { return k.indexOf(P) === 0; }).forEach(function (k) { localStorage.removeItem(k); });
    return S.idb().then(function (db) { db.transaction('takes', 'readwrite').objectStore('takes').clear(); }).catch(function () { });
  };
  var dbp = null;
  S.idb = function () {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('No IndexedDB'));
      var rq = indexedDB.open('athsing', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('takes'); };
      rq.onsuccess = function () { res(rq.result); }; rq.onerror = function () { rej(rq.error); };
    });
    return dbp;
  };
  S.putTake = function (slot, rec) {
    return S.idb().then(function (db) { return new Promise(function (res, rej) { var r = db.transaction('takes', 'readwrite').objectStore('takes').put(rec, slot); r.onsuccess = res; r.onerror = function () { rej(r.error); }; }); });
  };
  S.getTake = function (slot) {
    return S.idb().then(function (db) { return new Promise(function (res, rej) { var r = db.transaction('takes').objectStore('takes').get(slot); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { rej(r.error); }; }); });
  };
})();
