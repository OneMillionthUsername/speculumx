/** @jest-environment node */
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import ejsLayouts from 'express-ejs-layouts';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import renderEjs from '../utils/viewEngine.js';
import { Post } from '../models/postModel.js';

describe('view engine', () => {
  let dir;
  let app;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'views-'));
    fs.writeFileSync(path.join(dir, 'layout.ejs'), '<title><%= pageTitle %></title><%= metaRobots %>|<%- body %>');
    fs.writeFileSync(path.join(dir, 'own.ejs'), '<% pageTitle = "Eigener"; metaRobots = "noindex"; %>x');
    fs.writeFileSync(path.join(dir, 'plain.ejs'), 'y');
    app = express();
    app.engine('ejs', renderEjs);
    app.set('view engine', 'ejs');
    app.set('views', dir);
    app.use(ejsLayouts);
    app.use((req, res, next) => { res.locals.pageTitle = 'Standard'; res.locals.metaRobots = ''; next(); });
    app.get('/own', (req, res) => res.render('own'));
    app.get('/given', (req, res) => res.render('own', { pageTitle: 'Aus der Route' }));
    app.get('/plain', (req, res) => res.render('plain'));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it.each([
    ['/own', '<title>Eigener</title>noindex|x'],
    ['/given', '<title>Aus der Route</title>noindex|x'],
    ['/plain', '<title>Standard</title>|y'],
  ])('%s', async (url, expected) => {
    expect((await request(app).get(url)).text).toBe(expected);
  });
});

describe('posts without a category', () => {
  const base = { slug: 'ohne-kategorie', title: 'Ohne Kategorie', content: '<p>x</p>' };
  it('are valid when the category is null, but it must not be forgotten', () => {
    expect(Post.validate({ ...base, category_id: null }).error).toBeUndefined();
    expect(Post.validate(base).error).toBeDefined();
  });
});
