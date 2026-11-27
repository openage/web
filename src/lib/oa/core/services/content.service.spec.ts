/* tslint:disable:no-unused-variable */

import { TestBed, async, inject } from '@angular/core/testing';
import { ContentService } from './content.service';
import moment from 'moment';

describe('Service: Content', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ContentService]
    });
  });

  it('should ...', inject([ContentService], (service: ContentService) => {
    expect(service).toBeTruthy();
  }));

  it('should format ISO date strings without changing invalid date strings', inject([ContentService], (service: ContentService) => {
    const value = '2026-11-28T05:11:18.572Z';
    expect(service.transform(value, 'date-time')).toBe(moment(value).format('MMM D, YYYY h:mm A'));
    expect(service.transform('not-a-date', 'date-time')).toBe('not-a-date');
  }));
});
