import { TestBed } from '@angular/core/testing';

import { Recommandationservice } from './recommandationservice';

describe('Recommandationservice', () => {
  let service: Recommandationservice;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Recommandationservice);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
