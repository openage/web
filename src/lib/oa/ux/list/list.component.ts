/* eslint-disable no-constant-condition */
/* eslint-disable no-prototype-builtins */
import { ChangeDetectorRef, Component, effect, EventEmitter, inject, Injector, Input, OnDestroy, OnInit, Output, TemplateRef } from '@angular/core';
import { FieldEditorModel } from '../../core/models/field-editor.model';
import { Action } from '../../core/models/action.model';
import { ActionComponent } from "../action/action.component";
import { FieldEditorComponent } from '../../components/field-editor/field-editor.component';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IconComponent } from "../icon/icon.component";
import { InputTextComponent } from '../input/input.component';
import moment from 'moment';
import { ContextService } from '../../core/services/context.service';
import { Logger } from '../../core/models';
import { TransformService } from '../../core/services/transform.service';
import { StringService } from '../../core/services';
import { ContentService } from '../../core/services/content.service';
import { NavService } from '../../core/services/nav.service';
import { ConstantService } from '../../core/services/constant.service';
import { Subscription } from 'rxjs';
import { DataService } from '../../core/services/data.service';

@Component({
  selector: 'oa-list, oa-table',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.scss'],
  imports: [
    ActionComponent,
    FieldEditorComponent,
    CommonModule,
    FormsModule,
    IconComponent,
    InputTextComponent
    // PaginatorComponent,
    // PaginationControlsComponent
  ]
})
export class ListComponent implements OnDestroy, OnInit {

  @Input()
  class?: string;

  @Input()
  style: any;

  @Input()
  indexTemplate?: TemplateRef<any>;

  @Input()
  headerTemplate?: TemplateRef<any>;

  @Input()
  rowTemplate?: TemplateRef<any>;

  @Input()
  detailsTemplate?: TemplateRef<any>;

  @Input()
  footerTemplate?: TemplateRef<any>;

  @Input()
  cellTemplate?: TemplateRef<any>;

  @Input()
  actionTemplate?: TemplateRef<any>;

  @Input()
  editorTemplate?: TemplateRef<any>;

  @Input()
  options: any = {};

  // currentPage: number = 1;
  // pageSize: number = 10;

  @Input()
  value: any;

  @Input()
  actions: any = {}  // {} || []

  @Input()
  stats: any = {};

  @Input()
  view: 'form' | 'table' | 'template' | 'week' = 'table'

  @Output()
  changed: EventEmitter<any> = new EventEmitter();

  @Output()
  edited: EventEmitter<any> = new EventEmitter();

  @Input()
  edit!: (any: any) => any;

  @Output()
  saved: EventEmitter<any> = new EventEmitter();

  @Input()
  save!: (any: any) => any;

  @Output()
  canceled: EventEmitter<any> = new EventEmitter();

  @Input()
  cancel!: (any: any) => any;

  @Output()
  removed: EventEmitter<any> = new EventEmitter();

  @Input()
  remove!: (any: any, number: number) => any;

  @Output()
  selected: EventEmitter<any> = new EventEmitter();


  errors: any = {};
  isFormSubmit: boolean = false;

  rows: any[] = [];
  cols: any[] = [];
  isLoading = false;
  skeletonContent?: string;
  listContent?: string;
  listTemplate?: string;
  viewError?: string;

  initialized = false;
  logger = new Logger(ListComponent);

  context = inject(ContextService);
  private dataService = inject(DataService);
  router = inject(Router);
  location = inject(Location);
  transform = inject(TransformService);
  strings = inject(StringService);
  content = inject(ContentService);
  nav = inject(NavService);
  constants = inject(ConstantService);
  private changeDetector = inject(ChangeDetectorRef);
  private injector = inject(Injector);
  private isTemplateLoading = false;
  private isDataLoading = false;
  private boundDataSource?: any;
  private boundDataSubscription?: Subscription;
  isCustomTemplateLoaded = false;
  private resolvedValue?: any;
  operationMessage?: string;
  operationError?: string;

  constructor() { }

  ngOnInit(): void {

    this.options = this.options || {};
    this.view = this.options.view || 'table';
    this.style = this.options?.style || {};
    this.createActions();
    if (this.view === 'template') {
      const templateCode = this.options?.template?.code;
      if (templateCode) {
        void this.loadTemplate(templateCode);
      } else {
        this.viewError = 'Template view requires options.template.code';
        this.logger.error(this.viewError);
      }
    }

    if (typeof this.value === 'string') {
      const [key, ...properties] = this.value.split('.');
      const resolveValue = () => properties.reduce(
        (current: any, property: string) => current?.[property],
        this.context.data().get(key)
      );
      const updateBoundValue = () => {
        const source = this.context.data().get(key);
        if (source !== this.boundDataSource) {
          this.boundDataSubscription?.unsubscribe();
          this.boundDataSource = source;
          this.boundDataSubscription = properties.length && source?.subscribe
            ? source.subscribe(() => {
              const resolvedValue = resolveValue();
              if (resolvedValue) {
                this.setResolvedValue(resolvedValue, true);
                this.changeDetector.markForCheck();
              }
            })
            : undefined;
        }

        const resolvedValue = resolveValue();
        if (resolvedValue) {
          this.setResolvedValue(resolvedValue);
        } else {
          this.isDataLoading = true;
          this.updateLoadingState();
        }
      };
      updateBoundValue();
      effect(() => {
        this.context.data();
        updateBoundValue();
      }, { injector: this.injector });
    } else {
      this.setResolvedValue(this.value);
    }
  }

  ngOnDestroy(): void {
    this.boundDataSubscription?.unsubscribe();
  }

  private setResolvedValue(value: any, isStreamEmission = false): void {
    if (value === this.resolvedValue && !isStreamEmission) { return; }
    this.resolvedValue = value;

    if (value?.subscribe && !isStreamEmission) {
      this.isDataLoading = true;
      this.updateLoadingState();
      value.subscribe((resolvedValue: any) => {
        this.setResolvedValue(resolvedValue, true);
        this.changeDetector.markForCheck();
      });

      const hasResolvedPage = Array.isArray(value.items) &&
        (value.items.length > 0 || value.limit === 0 || value.count > 0);
      if (hasResolvedPage) {
        this.setResolvedValue(value, true);
        this.changeDetector.markForCheck();
      }
      return;
    }

    this.value = value;
    this.isDataLoading = false;
    this.init();
    this.initialized = true;
    this.updateLoadingState();
  }

  private async loadTemplate(code: string): Promise<void> {
    this.isTemplateLoading = true;
    this.updateLoadingState();

    try {
      const [template, skeleton] = await Promise.all([
        this.constants.templates.get(code),
        this.constants.templates.get(`${code}.skeleton`)
      ]);
      if (!template) {
        throw new Error(`List template '${code}' is empty`);
      }
      if (!skeleton) {
        throw new Error(`List template skeleton '${code}.skeleton' is empty`);
      }

      this.listTemplate = template;
      this.skeletonContent = skeleton;
      this.isCustomTemplateLoaded = true;
      this.viewError = undefined;
      this.renderListTemplate();
    } catch (error) {
      this.logger.error('Failed to load list template', code, error);
      this.viewError = `Unable to load list template '${code}' and its skeleton`;
    } finally {
      this.isTemplateLoading = false;
      this.updateLoadingState();
      this.changeDetector.markForCheck();
    }
  }

  private updateLoadingState(): void {
    this.isLoading = this.view === 'template' && (this.isTemplateLoading || this.isDataLoading);
  }

  private renderListTemplate(): void {
    if (!this.listTemplate) { return; }

    try {
      const templateContext = this.resolveTemplateContext();
      const rows = Object.keys(templateContext).length
        ? this.rows.map(row => ({ ...row, __template: templateContext }))
        : this.rows;
      this.listContent = this.content.inject(this.listTemplate, rows);
    } catch (error) {
      this.logger.error('Failed to render list template', error);
      this.isCustomTemplateLoaded = false;
      this.viewError = 'Unable to render list template';
    }
  }

  private resolveTemplateContext(): Record<string, any> {
    const configuredContext = this.options?.template?.context;
    if (!configuredContext || typeof configuredContext !== 'object' || Array.isArray(configuredContext)) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(configuredContext).map(([key, path]) => {
        if (typeof path !== 'string') {
          return [key, path];
        }

        const [source, ...properties] = path.split('.');
        const value = properties.reduce(
          (current: any, property: string) => current?.[property],
          this.context.data().get(source)
        );
        return [key, value];
      })
    );
  }

  init() {
    this.view = this.options.view || 'table';
    if (this.view === 'template') {
      if (!this.options?.template?.code) {
        this.viewError = 'Template view requires options.template.code';
        this.rows = [];
        return;
      }
    } else if (!this.options?.fields?.some((field: any) => field.key !== 'action')) {
      this.viewError = 'Table view requires at least one field';
      this.logger.error(this.viewError);
      this.rows = [];
      return;
    }

    this.viewError = undefined;
    const fields = this.options?.fields || [];
    this.cols = fields.filter((field: any) => field.key !== 'action');
    if (this.view === 'week') {
      const starDate = this.options.week.start
        ? moment(this.strings.inject(this.options.week.start, this.value))
        : moment();

      const weekStart = moment(starDate).startOf('week');
      for (let index = 0; index < 7; index++) {
        const field: any = {};
        const date = moment(weekStart).add(index, 'day')
        field.label = date.format('ddd');
        field.class = date.format('ddd');
        field.key = date.format('YYYY-MM-DD');
        this.cols.push(field);
      }
    }

    const actionCol = fields.find((field: any) => field.key === 'action');
    if (actionCol) {
      this.cols.push(actionCol);
    }

    const rowData = this.value?.items || this.value;
    this.value = rowData == null ? [] : Array.isArray(rowData) ? rowData : [rowData];
    if (this.view === 'template' && !this.isCustomTemplateLoaded) {
      this.rows = this.transform.apply(this.value, this.options?.transforms);
      return;
    }
    this.rows = this.transform.apply(this.value, this.options?.transforms);
    this.renderListTemplate();
  }

  select(item: any): void {
    this.value.forEach((i: any) => i.isSelected = false);
    (item as any).isSelected = true;
    this.selected.emit(item);
    // to add route /{selected route name} from the url
    if (this.options?.type && this.options?.type == 'detail') {
      this.enableEditMode(item)
    } else if (this.options?.entity) {
      this.nav.goto({
        type: this.options.entity.type,
        code: item.code,
        id: item.id
      });
    } else {
      const currentUrl = this.location.path();
      const newUrl = `${currentUrl}/${encodeURIComponent(item.code)}`;
      this.router.navigateByUrl(newUrl);
    }
  }

  enableEditMode(item: any) {
    item.isEditMode = true;
  }

  saveEdit(item: any) {
    item.isEditMode = false;
  }

  cancelEdit(item: any) {
    item.isEditMode = false;
  }
  // setRows() {
  //   this.rows = []

  //   this.value.forEach(item => {
  //     let rowItem = { item: item, columns: this.setField(this.options, item) }
  //     this.rows.push(rowItem)
  //   })
  // }

  // setField(options, row) {
  //   let columns = []
  //   options.fields.forEach(column => {
  //     let columnItem = column
  //     columnItem.value = column.key.split('.').reduce((obj, level) => obj && obj[level], row);
  //     // columnItem['isKeyExists'] = this.checkKeyExists(row, column.key)
  //     columns.push(columnItem)
  //   })

  //   return JSON.parse(JSON.stringify(columns))
  // }


  createActions() {
    const field = this.options?.fields?.find((f: { key: string; }) => f.key === 'action')
    if (!field) { return }

    // this.actions = this.actions || {};

    // if (Array.isArray(this.actions)) {
    //   const actions: any = {};
    //   this.actions.forEach(action => {
    //     if (typeof action === 'function') {
    //       actions[action.name] = {
    //         code: action.name,
    //         event: action
    //       }
    //     } else {
    //       actions[action.code] = action;
    //     }
    //   });
    //   this.actions = actions;
    // } else {
    //   for (const code in this.actions) {
    //     const action = this.actions[code];
    //     if (typeof action === 'function') {
    //       this.actions[code] = {
    //         code: code,
    //         event: action
    //       }
    //     }
    //   }
    // }

    const actions: Action[] = [];

    (field?.config?.actions || []).forEach((action: any) => {

      if (typeof action === 'string') {
        action = {
          code: action
        };
      }

      if (this.actions[action.code]) {
        action.event = this.actions[action.code].event;
      }

      switch (action.code) {
        case 'select':
          if (!action.event) {
            action.event = (i: any) => { this.onSelect(i); };
          }
          break;

        case 'edit':
          if (!action.event) {
            action.event = (i: any) => { this.onEdit(i); };
          }
          break;

        case 'save':
          if (!action.event) {
            action.event = (i: any) => { this.onSave(i); }
          }
          break;

        case 'cancel':
          if (!action.event) {
            action.event = (i: any) => { this.onCancel(i); }
          }
          break;

        case 'remove':
          if (!action.event) {
            action.event = (i: any) => { this.onRemove(i); }
          }
          break;
      }

      action.type = action.type || 'icon';
      action.style = action.style || (action.type === 'icon' ? 'subtle' : 'default');
      actions.push(new Action(action));
    });

    this.actions = actions.filter(i => this.context.hasPermission(i.permissions));
  }

  actionsFor(item: any): Action[] {
    if (!Array.isArray(this.actions)) {
      return [];
    }

    return this.actions.filter((action: Action) => {
      if (action.code !== 'remove') {
        return true;
      }

      if (this.options?.details?.fields?.length && !item?.isSelected) {
        return false;
      }

      return !this.options?.remove?.preventCurrentSession || this.canRemove(item);
    });
  }

  isCurrentSession(item: any): boolean {
    const currentId = this.context.session()?.id;
    return currentId !== undefined && currentId !== null &&
      String(currentId).trim() !== '' &&
      item?.id !== undefined && item?.id !== null &&
      String(currentId) === String(item.id);
  }

  hasCurrentSession(): boolean {
    const currentId = this.context.session()?.id;
    return currentId !== undefined && currentId !== null && String(currentId).trim() !== '';
  }

  toggleDetails(item: any): void {
    if (!this.options?.details?.fields?.length) {
      return;
    }

    const isSelected = !item.isSelected;
    this.rows.forEach(row => row.isSelected = false);
    item.isSelected = isSelected;
  }



  checkKeyExists(item: any, key: any) {
    let isExists = false;
    if (key.includes('.')) {
      const value = key.split('.').reduce((obj: any, level: any) => obj && obj[level], item)
      if (value === undefined) {
        isExists = false;
      } else {
        isExists = true;
      }
    } else {
      isExists = item.hasOwnProperty(key)
    }

    return isExists
  }

  resetError(ms = 5000) {
    setTimeout(() => {
      this.isFormSubmit = false;
      this.errors = {}
    }, ms)
  }

  onReset() {
    // this.init(this.options.columns);
    this.resetError(0);
  }

  setValue(obj: any, key: any, value: any, i = 0): any {
    if (typeof obj === 'object' && !obj.hasOwnProperty(key[i]) && (i < (key.length - 1))) {
      obj[key[i]] = {}
    }

    if (obj[key[i]] && typeof obj[key[i]] === 'object' && !Array.isArray(obj[key[i]])) {
      return this.setValue(obj[key[i]], key, value, i + 1)
    }

    obj[key[i]] = value
    return
  }

  setData(columns: any) {
    for (const column of columns) {
      if (typeof column.control === 'object') {
        this.setData(column.control.columns)
      } else {
        this.setValue(this.value, column.key.split('.'), column.value);
      }
    }
  }

  setFieldValue(field: FieldEditorModel, item: any, value: any): void {
    if (!field.key) { return; }
    this.setValue(item, this.parseKeyPath(field.key), value);
  }

  onSubmit(columns: any) {
    if (this.view === 'table' || this.view === 'template') {
      this.changed.emit(this.value);
      return
    }

    this.isFormSubmit = true;
    setTimeout(() => {
      if (this.errors && Object.keys(this.errors).length && Object.values(this.errors).find(v => v !== undefined && v !== null && v !== '')) {
        this.resetError();
        return;
      }
      this.setData(columns)
      this.changed.emit(this.value);
    }, 0);
  }

  isEmpty(item: any) {
    item = item || {}
    if (!Object.values(item).find(v => v !== undefined || v !== null || v !== '')) {
      return true
    }
    return false
  }
  onSelect(item: any) {
    if (this.select) { this.select(item); }
  }

  onEdit(item: any) {
    item.isEditing = true;
    if (this.edit) { this.edit(item); }
    this.edited.emit(item)
  }

  onSave(item: any) {
    if (!this.isEmpty(item)) {
      item.isEditing = false;
      if (this.save) { this.save(item); }
      this.saved.emit(item);
    }
  }

  onCancel(item: any) {
    item.isEditing = false;
    if (this.cancel) { this.cancel(item); }
    this.canceled.emit(item);
  }

  onRemove(item: any) {
    if (this.options?.remove?.source) {
      if (!this.getRemoveSource()) {
        this.logger.error('Cannot remove a list item because its configured source is invalid.');
        this.operationError = 'This action is unavailable because its data source is invalid.';
        return;
      }

      if (this.options.remove.preventCurrentSession && !this.canRemove(item)) {
        this.logger.error('Cannot remove the current session or verify the active session.');
        this.operationError = this.isCurrentSession(item)
          ? 'The current session cannot be expired from this page.'
          : 'The current session could not be verified. Expiration is disabled.';
        return;
      }

      this.operationMessage = undefined;
      this.operationError = undefined;
      item.removalError = undefined;
      item.isConfirmingRemoval = true;
      return;
    }

    item.isDeleted = true;
    const index = this.value.findIndex((i: any) => i.isDeleted);
    this.value.splice(index, 1);
    if (this.remove) { this.remove(item, index); }
    this.removed.emit(item);
  }

  cancelRemove(item: any): void {
    item.isConfirmingRemoval = false;
    item.removalError = undefined;
  }

  async confirmRemove(item: any): Promise<void> {
    if (!item?.isConfirmingRemoval || item.isRemoving) {
      return;
    }

    if (this.options?.remove?.preventCurrentSession && !this.canRemove(item)) {
      this.logger.error('Cannot remove the current session or verify the active session.');
      this.operationError = this.isCurrentSession(item)
        ? 'The current session cannot be expired from this page.'
        : 'The current session could not be verified. Expiration is disabled.';
      return;
    }

    const source = this.getRemoveSource();
    if (!source || item.id === undefined || item.id === null) {
      this.logger.error('Cannot remove a list item without a valid source and record ID.');
      item.removalError = 'This item cannot be removed because its source or ID is unavailable.';
      return;
    }

    item.isRemoving = true;
    item.removalError = undefined;
    this.operationMessage = undefined;
    this.operationError = undefined;

    try {
      const removed = await this.dataService.remove(item.id, source);
      if (!removed) {
        throw new Error('The data source did not confirm removal.');
      }

      item.isConfirmingRemoval = false;
      this.operationMessage = this.options?.remove?.successMessage || 'Item removed.';

      if (typeof this.boundDataSource?.refresh === 'function') {
        try {
          await this.boundDataSource.refresh();
        } catch (error) {
          this.logger.error('Item was removed, but the list could not be refreshed.', error);
          this.removeLocalItem(item);
          this.operationError = this.options?.remove?.refreshErrorMessage ||
            'The item was removed, but the list could not be refreshed.';
        }
      } else {
        this.removeLocalItem(item);
      }
    } catch (error) {
      this.logger.error('Failed to remove list item.', item.id, error);
      item.removalError = this.options?.remove?.errorMessage || 'The item could not be removed. Try again.';
    } finally {
      item.isRemoving = false;
      this.changeDetector.markForCheck();
    }
  }

  private canRemove(item: any): boolean {
    const currentId = this.context.session()?.id;
    return currentId !== undefined && currentId !== null &&
      String(currentId).trim() !== '' &&
      item?.id !== undefined && item?.id !== null &&
      String(currentId) !== String(item.id);
  }

  private getRemoveSource(): Record<string, unknown> | undefined {
    const source = this.options?.remove?.source;
    if (!source || typeof source !== 'object' || Array.isArray(source) ||
      (source.provider !== 'oa' && source.provider !== 'remote') ||
      typeof source.src !== 'string' || !source.src.trim()) {
      return undefined;
    }
    return source;
  }

  private removeLocalItem(item: any): void {
    const id = String(item.id);
    this.rows = this.rows.filter(row => String(row?.id) !== id);
    if (Array.isArray(this.value)) {
      this.value = this.value.filter((row: any) => String(row?.id) !== id);
    }
  }

  getClass(field: FieldEditorModel, item: any) {
    let valueClass = field.style?.value?.class || this.style?.value?.class;

    if (!valueClass || typeof valueClass === 'string') {
      return valueClass || '';
    }

    const value = this.getValue(field, item);
    valueClass = valueClass.find((c: any) => {
      switch (c.operator) {
        case '>':
          return value > c.value || item[c.key1] > item[c.key2];
        case '>=':
          return value >= c.value || item[c.key1] >= item[c.key2];
        case '<':
          return value < c.value || item[c.key1] < item[c.key2];
        case '<=':
          return value <= c.value || item[c.key1] <= item[c.key2];

        case '===':
        case '==':
        case '=':
          return value === c.value || item[c.key1] === item[c.key2];

        case '!==':
        case '!=':
          return value !== c.value || item[c.key1] !== item[c.key2];
      }
      return
    })

    if (valueClass) {
      return valueClass.class;
    }

    return '';
  }

  getStyle(field: any, item: any) {

    let valueStyle = field.style?.value?.styles || field.style?.value?.style || this.style?.value?.style || {};

    if (!Array.isArray(valueStyle)) {
      return valueStyle;
    } else if (!valueStyle.length) {
      return {};
    }

    const value = this.getValue(field, item);

    valueStyle = valueStyle.find((c: any) => {
      switch (c.operator) {
        case '>':
          return value > c.value;
        case '>=':
          return value >= c.value;
        case '<':
          return value < c.value;
        case '<=':
          return value <= c.value;

        case '===':
        case '==':
        case '=':
          return value === c.value;

        case '!==':
        case '!=':
          return value !== c.value;
      }
      return
    });
    return valueStyle?.style || {};
  }

  getValue(field: FieldEditorModel, item: any): any {
    if (!field.key) return null;

    const keys = this.parseKeyPath(field.key);
    let value = this.getNestedValue(item, keys);

    if (value === undefined || value === null) {
      value = field?.value?.default;
    }

    return this.formatValue(field, value, item);
  }

  formatValue(field: any, value: any, item: any): any {
    if (!value) return value;
    return this.content.transform(value, field.format)
  }


  parseKeyPath(key: string): (string | number)[] {
    return key
      .replace(/\[(\d+)]/g, '.$1')
      .split('.')
      .map(segment => isNaN(Number(segment)) ? segment : Number(segment));
  }

  getNestedValue(obj: any, path: (string | number)[]): any {

    let current = obj;

    for (const key of path) {
      if (current == null || !current.hasOwnProperty(key)) {

        return undefined;
      }
      current = current[key];
    }

    return current;
  }

  getLabel(field: FieldEditorModel): string | number {
    const label = field.label;

    return label!;
  }

  getSummary(field: any) {

    if (!field.summary) {
      return '';
    }

    if (field.summary.value) {
      return field.summary.value;
    }

    let value = this.stats[field.key];
    if (value) {
      return value;
    }

    const numOr0 = (n: any) => {
      if (isNaN(n)) return 0;

      if (typeof n === 'number') return n;

      return parseFloat(n);
    }

    switch (field.summary.type) {
      case 'sum':
        value = this.value.reduce((t: any, i: any) => t + numOr0(i[field.key]), 0);
        break;

      case 'min':
        value = Math.min(...this.value.map((i: any) => numOr0(i[field.key])));
        break;

      case 'max':
        value = Math.max(...this.value.map((i: any) => numOr0(i[field.key])));
        break;

      case 'average':
        value = this.value.reduce((t: any, i: any) => t + numOr0(i[field.key]), 0) / this.value.length;
        break;

      case 'count':
        value = this.value.length;
        break;
    }

    return value;
  }

  isCellClickable(field: FieldEditorModel) {
    return !!field?.config?.click;
  }
  onCellClick(field: any, item: any) {

    const config = field?.config?.click || field?.click || {};

    if (config.toggle === 'details') {
      item.isSelected = !item.isSelected;
      return;
    }

    // let click = field.click || {}
    // if (!(click.params || click.config)) {
    //   return;
    // }

    // const obj = this.params || {};

    // for (const param of (click.params || [])) {
    //   if (param.value) {
    //     obj[param.key] = param.value;
    //   } else if (param.field) {
    //     obj[param.key] = item[param.field] || this.params[param.field];
    //   }
    // }

    // this.selected.emit({
    //   dialog: click.dialog,
    //   routerLink: click.routerLink,
    //   params: obj,
    //   config: click.config
    // });
  }
}
