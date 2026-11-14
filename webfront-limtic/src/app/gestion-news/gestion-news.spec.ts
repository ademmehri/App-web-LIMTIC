import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GestionNews } from './gestion-news';

describe('GestionNews', () => {
  let component: GestionNews;
  let fixture: ComponentFixture<GestionNews>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestionNews],
    }).compileComponents();

    fixture = TestBed.createComponent(GestionNews);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
