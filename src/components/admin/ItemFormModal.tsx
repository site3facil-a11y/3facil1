import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Trash2, 
  Image as ImageIcon, 
  Check, 
  Car, 
  Home, 
  ShoppingBag, 
  Briefcase,
  Upload,
  Building2,
  KeyRound,
  Tag,
  Bath,
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { StoreItem, StoreProfile } from '../../types/store';
import { useStoreContext } from '../../context/StoreContext';
import { formatCurrency } from '../../utils/formatters';
import { CurrencyInput } from '../common/CurrencyInput';
import { SafeImage } from '../common/SafeImage';
import {
  getMetroNeighborhoodPlaceholder,
  getNeighborhoodSuggestions,
} from '../../data/belemAddresses';
import { normalizeClientStoreType } from '../../utils/urlRouting';
import { sanitizeUserErrorMessage } from '../../utils/friendlyErrors';

const DEFAULT_PRODUCT_CATEGORIES = [
  'Geral',
  'Alimentação & Marmitas',
  'Bebidas',
  'Moda & Acessórios',
  'Eletrônicos',
  'Casa & Decoração',
  'Beleza & Perfumaria',
  'Informática',
];

const DEFAULT_SERVICE_CATEGORIES = [
  'Consultoria',
  'Manutenção & Reparos',
  'Beleza & Estética',
  'Saúde & Bem-estar',
  'Aulas & Treinamentos',
  'Design & Marketing',
  'Reformas & Construção',
  'Geral',
];

interface ItemFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemToEdit: StoreItem | null;
  store: StoreProfile;
  onItemSaved?: (item: StoreItem, isEdit: boolean) => void;
}

export const ItemFormModal: React.FC<ItemFormModalProps> = ({
  isOpen,
  onClose,
  itemToEdit,
  store,
  onItemSaved,
}) => {
  const { addItem, updateItem, currentStoreItems, theme } = useStoreContext();
  const isDark = theme === 'dark';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const labelCls = isDark ? 'text-slate-300' : 'text-slate-700';
  const fieldBaseCls = isDark
    ? 'bg-slate-950 text-slate-200 border-slate-800 placeholder:text-slate-500'
    : 'bg-white text-slate-900 border-slate-300 placeholder:text-slate-400';
  const sectionDividerCls = isDark ? 'border-slate-800' : 'border-slate-200';
  const softCardCls = isDark ? 'bg-slate-950/60 border-slate-800/80' : 'bg-slate-50 border-slate-200';

  // Campos Básicos Comuns
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(false);
  const [imagesList, setImagesList] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const activeItemType = normalizeClientStoreType(itemToEdit?.itemType || store.type);
  const activeItemTypeLabel =
    activeItemType === 'servico'
      ? 'serviço'
      : activeItemType === 'veiculo'
      ? 'veículo'
      : activeItemType === 'imovel'
      ? 'imóvel'
      : 'produto';

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const fieldErrorCls = (field: string) =>
    fieldErrors[field] ? '!border-rose-500 ring-1 ring-rose-500/40' : '';

  const renderFieldError = (field: string) =>
    fieldErrors[field] ? (
      <p
        className={`mt-1 text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
        role="status"
      >
        {fieldErrors[field]}
      </p>
    ) : null;

  // 1. Veículo (Venda)
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [version, setVersion] = useState('');
  const [yearFab, setYearFab] = useState<number>(2023);
  const [yearModel, setYearModel] = useState<number>(2024);
  const [mileage, setMileage] = useState<number>(0);
  const [transmission, setTransmission] = useState<'automatico' | 'manual' | 'cvt'>('automatico');
  const [fuel, setFuel] = useState<'flex' | 'gasolina' | 'diesel' | 'hibrido' | 'eletrico'>('flex');
  const [color, setColor] = useState('Preto');
  const [plateEnd, setPlateEnd] = useState('Final 8');
  const [priceCar, setPriceCar] = useState<number>(0);
  const [fipePrice, setFipePrice] = useState<number>(0);
  const [uniqueOwner, setUniqueOwner] = useState(true);
  const [inspectionsDone, setInspectionsDone] = useState(true);
  const [accessoriesText, setAccessoriesText] = useState('');

  // 2. Imóvel
  const [transactionType, setTransactionType] = useState<'venda' | 'aluguel'>('venda');
  const [propertyType, setPropertyType] = useState<'apartamento' | 'casa' | 'ponto_comercial' | 'terreno' | 'cobertura'>('apartamento');
  const [priceProperty, setPriceProperty] = useState<number>(0);
  const [condoFee, setCondoFee] = useState<number>(0);
  const [iptu, setIptu] = useState<number>(0);
  const [areaUtil, setAreaUtil] = useState<number>(80);
  const [bedrooms, setBedrooms] = useState<number>(2);
  const [bathrooms, setBathrooms] = useState<number>(2);
  const [garageSpots, setGarageSpots] = useState<number>(1);
  const [neighborhood, setNeighborhood] = useState('');
  const [cityProperty, setCityProperty] = useState(store.city || 'Belém');
  const [amenitiesText, setAmenitiesText] = useState('');

  // 3. Produto
  const [categoryProduct, setCategoryProduct] = useState('Geral');
  const [isCustomProductCategory, setIsCustomProductCategory] = useState(false);
  const [priceProduct, setPriceProduct] = useState<number>(0);
  const [promotionalPrice, setPromotionalPrice] = useState<number>(0);
  const [sku, setSku] = useState('');
  const [brandProduct, setBrandProduct] = useState('');
  const [inStock, setInStock] = useState(true);
  const [stockQuantity, setStockQuantity] = useState<number>(10);
  const [conditionProduct, setConditionProduct] = useState<'novo' | 'usado'>('novo');
  const [colorsText, setColorsText] = useState('');

  // 4. Serviço
  const [categoryService, setCategoryService] = useState('Consultoria');
  const [isCustomServiceCategory, setIsCustomServiceCategory] = useState(false);
  const [priceService, setPriceService] = useState<number>(0);
  const [priceType, setPriceType] = useState<'fixo' | 'a_partir_de' | 'sob_consulta'>('a_partir_de');
  const [estimatedDuration, setEstimatedDuration] = useState('5 a 10 dias úteis');
  const [includedText, setIncludedText] = useState('');

  const existingCategories = React.useMemo(() => {
    const items = Array.isArray(currentStoreItems) ? currentStoreItems : [];
    const fromItems = items
      .map((it) => ('category' in it && it.category ? it.category.trim() : ''))
      .filter(Boolean);
    const base = activeItemType === 'servico' ? DEFAULT_SERVICE_CATEGORIES : DEFAULT_PRODUCT_CATEGORIES;
    return Array.from(new Set([...base, ...fromItems]));
  }, [currentStoreItems, activeItemType]);

  const existingCategoriesRef = useRef(existingCategories);
  existingCategoriesRef.current = existingCategories;

  useEffect(() => {
    if (!isOpen) return;
    setSaveError(null);
    setUploadError(null);
    setFieldErrors({});
    setIsSaving(false);
    const knownCategories = existingCategoriesRef.current;

    if (itemToEdit) {
      setTitle(itemToEdit.title);
      setDescription(itemToEdit.description);
      setFeatured(itemToEdit.featured);
      setImagesList(itemToEdit.images && itemToEdit.images.length > 0 ? itemToEdit.images : []);

      if (itemToEdit.itemType === 'veiculo') {
        setBrand(itemToEdit.brand);
        setModel(itemToEdit.model);
        setVersion(itemToEdit.version || '');
        setYearFab(itemToEdit.yearFab);
        setYearModel(itemToEdit.yearModel);
        setMileage(itemToEdit.mileage);
        setTransmission(itemToEdit.transmission as any);
        setFuel(itemToEdit.fuel as any);
        setColor(itemToEdit.color);
        setPlateEnd(itemToEdit.plateEnd || '');
        setPriceCar(itemToEdit.price);
        setFipePrice(itemToEdit.fipePrice || 0);
        setUniqueOwner(!!itemToEdit.uniqueOwner);
        setInspectionsDone(!!itemToEdit.inspectionsDone);
        setAccessoriesText((itemToEdit.accessories || []).join('\n'));
      } else if (itemToEdit.itemType === 'imovel') {
        const rawPropType = (itemToEdit.propertyType as any) === 'comercial' ? 'ponto_comercial' : itemToEdit.propertyType;
        setPropertyType(rawPropType as any);
        setTransactionType(itemToEdit.transactionType || 'venda');
        setPriceProperty(itemToEdit.price);
        setCondoFee(itemToEdit.condoFee || 0);
        setIptu(itemToEdit.iptu || 0);
        setAreaUtil(itemToEdit.areaUtil || 80);
        setBedrooms(itemToEdit.bedrooms || 0);
        setBathrooms(itemToEdit.bathrooms || 1);
        setGarageSpots(itemToEdit.garageSpots || 0);
        setNeighborhood(itemToEdit.neighborhood || '');
        setCityProperty(itemToEdit.city || store.city || 'Belém');
        setAmenitiesText((itemToEdit.amenities || []).join('\n'));
      } else if (itemToEdit.itemType === 'produto') {
        const cat = itemToEdit.category || 'Geral';
        setCategoryProduct(cat);
        setIsCustomProductCategory(!DEFAULT_PRODUCT_CATEGORIES.includes(cat) && !knownCategories.includes(cat));
        setPriceProduct(itemToEdit.price);
        setPromotionalPrice(itemToEdit.promotionalPrice || 0);
        setSku(itemToEdit.sku || '');
        setBrandProduct(itemToEdit.brand || '');
        setInStock(itemToEdit.inStock);
        setStockQuantity(itemToEdit.stockQuantity || 0);
        setConditionProduct(itemToEdit.condition as any);
        setColorsText((itemToEdit.colors || []).join('\n'));
      } else if (itemToEdit.itemType === 'servico') {
        const cat = itemToEdit.category || 'Consultoria';
        const rawPt = (itemToEdit as any).priceType;
        const normalizedPt: 'fixo' | 'a_partir_de' | 'sob_consulta' =
          rawPt === 'fixo' || rawPt === 'sob_consulta' || rawPt === 'a_partir_de'
            ? rawPt
            : 'a_partir_de';
        setCategoryService(cat);
        setIsCustomServiceCategory(!DEFAULT_SERVICE_CATEGORIES.includes(cat) && !knownCategories.includes(cat));
        setPriceService(Number(itemToEdit.price) || 0);
        setPriceType(normalizedPt);
        setEstimatedDuration(itemToEdit.estimatedDuration || '');
        setIncludedText(
          (Array.isArray(itemToEdit.includedItems) ? itemToEdit.includedItems : []).join('\n')
        );
      }
    } else {
      // Defaults para novo item
      setTitle('');
      setDescription('');
      setFeatured(false);
      setImagesList([]);
      setNewImageUrl('');
      setIsCustomProductCategory(false);
      setIsCustomServiceCategory(false);
      setCategoryProduct('Geral');
      setCategoryService('Consultoria');
      setPriceCar(0);
      setPriceProperty(0);
      setCondoFee(0);
      setIptu(0);
      setBedrooms(2);
      setBathrooms(1);
      setGarageSpots(1);
      setAreaUtil(80);
      setTransactionType('venda');
      setPropertyType('apartamento');
      setPriceProduct(0);
      setPromotionalPrice(0);
      setPriceService(0);
      setPriceType('a_partir_de');
      setEstimatedDuration('');
      setNeighborhood('');
      setCityProperty(store.city || 'Belém');
      setAmenitiesText('');
      setAccessoriesText('');
      setIncludedText('');
    }
  }, [itemToEdit, isOpen, store.id, store.city]);

  if (!isOpen) return null;

  // Manipular upload de imagens através da rota segura POST /api/uploads
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadError(null);
    setIsUploading(true);

    const uploadedUrls: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        if (imagesList.length + uploadedUrls.length >= 20) {
          setUploadError('Limite máximo de 20 fotos por item atingido.');
          break;
        }

        const file = files[i];
        setUploadProgress(`Processando e enviando foto ${i + 1} de ${files.length} (${file.name})...`);

        const formData = new FormData();
        formData.append('image', file);
        formData.append('storeId', store.id);
        if (itemToEdit?.id) {
          formData.append('itemId', itemToEdit.id);
        }

        const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const response = await fetch('/api/uploads', {
          method: 'POST',
          body: formData,
          headers
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (response.status === 413) {
            throw new Error(`A foto "${file.name}" ultrapassa o limite de 5MB. Escolha uma imagem menor.`);
          } else if (response.status === 401 || response.status === 403) {
            throw new Error('Sua sessão expirou ou você não tem permissão para enviar fotos.');
          } else {
            console.warn('[ItemFormModal] Falha no upload:', response.status, data);
            throw new Error(
              sanitizeUserErrorMessage(data?.error?.message, {
                status: response.status,
                context: 'upload',
              })
            );
          }
        }

        if (data.url) {
          uploadedUrls.push(data.url);
        }
      }

      if (uploadedUrls.length > 0) {
        setImagesList((prev) => [...prev, ...uploadedUrls]);
      }
    } catch (err: any) {
      console.warn('[ItemFormModal] Erro ao enviar fotos:', err);
      setUploadError(
        sanitizeUserErrorMessage(err?.message, {
          context: 'upload',
        })
      );
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleMoveImage = (fromIndex: number, direction: -1 | 1) => {
    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= imagesList.length) return;
    setImagesList((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, item);
      return copy;
    });
  };

  const handleAddImageUrl = () => {
    if (newImageUrl.trim()) {
      if (imagesList.length >= 20) {
        setUploadError('Limite máximo de 20 fotos atingido.');
        return;
      }
      setImagesList((prev) => [...prev, newImageUrl.trim()]);
      setNewImageUrl('');
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    const photoToRemove = imagesList[indexToRemove];
    if (photoToRemove && photoToRemove.startsWith('/uploads/')) {
      const filename = photoToRemove.replace('/uploads/', '');
      const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
      fetch(`/api/uploads/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      }).catch(() => {});
    }
    setImagesList((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const validateBeforeSubmit = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    const trimmedTitle = title.trim();

    if (activeItemType === 'servico') {
      if (!trimmedTitle) {
        errors.title = 'Falta preencher o título do anúncio.';
      } else if (trimmedTitle.length < 2) {
        errors.title = 'O título do anúncio precisa ter pelo menos 2 letras.';
      }
      if (isCustomServiceCategory && !categoryService.trim()) {
        errors.categoryService = 'Falta preencher a categoria do serviço.';
      }
      if (priceService < 0) {
        errors.priceService = 'O valor do serviço não pode ser negativo.';
      } else if (priceType !== 'sob_consulta' && priceService <= 0) {
        errors.priceService = "Informe o valor do serviço ou mude o tipo de preço para 'Sob Consulta'.";
      }
    } else if (activeItemType === 'produto') {
      if (!trimmedTitle) {
        errors.title = 'Falta preencher o título do anúncio.';
      } else if (trimmedTitle.length < 2) {
        errors.title = 'O título do anúncio precisa ter pelo menos 2 letras.';
      }
      if (isCustomProductCategory && !categoryProduct.trim()) {
        errors.categoryProduct = 'Falta preencher a categoria do produto.';
      }
      if (priceProduct <= 0) {
        errors.priceProduct = 'Informe o preço normal do produto.';
      }
      if (promotionalPrice > 0 && priceProduct > 0 && promotionalPrice >= priceProduct) {
        errors.promotionalPrice = 'O preço promocional deve ser menor que o preço normal.';
      }
    } else if (activeItemType === 'veiculo') {
      if (!brand.trim()) {
        errors.brand = 'Falta preencher a marca do veículo.';
      }
      if (!model.trim()) {
        errors.model = 'Falta preencher o modelo do veículo.';
      }
      if (priceCar <= 0) {
        errors.priceCar = 'Informe o preço de venda do veículo.';
      }
    } else if (activeItemType === 'imovel') {
      if (priceProperty <= 0) {
        errors.priceProperty =
          transactionType === 'venda'
            ? 'Informe o valor de venda do imóvel.'
            : 'Informe o valor do aluguel do imóvel.';
      }
      if (!neighborhood.trim()) {
        errors.neighborhood = 'Falta preencher o bairro do imóvel.';
      }
    }

    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setSaveError(null);
    const validationErrors = validateBeforeSubmit();
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setSaveError(Object.values(validationErrors)[0]);
      return;
    }
    setFieldErrors({});
    setIsSaving(true);

    try {
      const finalImages = imagesList;
      let result: { success: boolean; item?: StoreItem; error?: string } | null = null;
      const editIdentity = itemToEdit
        ? {
            id: itemToEdit.id,
            storeId: itemToEdit.storeId,
            createdAt: itemToEdit.createdAt,
            updatedAt: itemToEdit.updatedAt,
          }
        : null;

      if (activeItemType === 'veiculo') {
        const vehiclePayload = {
          itemType: 'veiculo' as const,
          title: title.trim() || `${brand.trim()} ${model.trim()} ${version.trim()}`.trim(),
          description: description.trim(),
          images: finalImages,
          featured,
          brand: brand.trim(),
          model: model.trim(),
          version: version.trim(),
          yearFab: Number(yearFab) || 2023,
          yearModel: Number(yearModel) || 2024,
          mileage: Number(mileage) || 0,
          transmission,
          fuel,
          color: color.trim(),
          plateEnd: plateEnd.trim(),
          price: Number(priceCar) || 0,
          fipePrice: Number(fipePrice) > 0 ? Number(fipePrice) : undefined,
          uniqueOwner,
          inspectionsDone,
          accessories: accessoriesText.split('\n').map((s) => s.trim()).filter(Boolean),
          status: (itemToEdit?.status as any) || 'disponivel',
        };

        result = editIdentity
          ? await updateItem({ ...editIdentity, ...vehiclePayload } as StoreItem)
          : await addItem(vehiclePayload);
      } else if (activeItemType === 'imovel') {
        const propertyPayload = {
          itemType: 'imovel' as const,
          title:
            title.trim() ||
            `${propertyType === 'apartamento' ? 'Apartamento' : propertyType === 'casa' ? 'Casa' : propertyType === 'ponto_comercial' ? 'Ponto Comercial' : propertyType === 'terreno' ? 'Terreno' : 'Cobertura'} para ${transactionType === 'venda' ? 'Venda' : 'Aluguel'}${neighborhood.trim() ? ` em ${neighborhood.trim()}` : ''}`,
          description: description.trim(),
          images: finalImages,
          featured,
          propertyType: (propertyType === 'ponto_comercial' ? 'comercial' : propertyType) as any,
          transactionType,
          price: Number(priceProperty) || 0,
          condoFee: Number(condoFee) > 0 ? Number(condoFee) : undefined,
          iptu: Number(iptu) > 0 ? Number(iptu) : undefined,
          areaUtil: Number(areaUtil) || 50,
          bedrooms: Number(bedrooms) || 0,
          suites: 0,
          bathrooms: Number(bathrooms) || 1,
          garageSpots: Number(garageSpots) || 0,
          neighborhood: neighborhood.trim() || 'Centro',
          city: cityProperty.trim() || store.city || 'Belém',
          state: store.state || 'PA',
          amenities: amenitiesText.split('\n').map((s) => s.trim()).filter(Boolean),
          status: (itemToEdit?.status as any) || 'disponivel',
        };

        result = editIdentity
          ? await updateItem({ ...editIdentity, ...propertyPayload } as StoreItem)
          : await addItem(propertyPayload);
      } else if (activeItemType === 'produto') {
        const productPayload = {
          itemType: 'produto' as const,
          title: title.trim(),
          description: description.trim(),
          images: finalImages,
          featured,
          category: categoryProduct.trim() || 'Geral',
          price: Number(priceProduct) || 0,
          promotionalPrice: Number(promotionalPrice) > 0 ? Number(promotionalPrice) : undefined,
          sku: sku.trim(),
          brand: brandProduct.trim(),
          inStock,
          stockQuantity: Number(stockQuantity) || 0,
          condition: conditionProduct,
          colors: colorsText.split('\n').map((s) => s.trim()).filter(Boolean),
          status: (itemToEdit?.status as any) || 'ativo',
        };

        result = editIdentity
          ? await updateItem({ ...editIdentity, ...productPayload } as StoreItem)
          : await addItem(productPayload);
      } else if (activeItemType === 'servico') {
        const servicePayload = {
          itemType: 'servico' as const,
          title: title.trim(),
          description: description.trim(),
          images: finalImages,
          featured,
          category: categoryService.trim() || 'Geral',
          price: priceType === 'sob_consulta' && !(Number(priceService) > 0) ? 0 : Number(priceService) || 0,
          priceType,
          estimatedDuration: estimatedDuration.trim(),
          includedItems: includedText.split('\n').map((s) => s.trim()).filter(Boolean),
          status: (itemToEdit?.status as any) || 'ativo',
        };

        result = editIdentity
          ? await updateItem({ ...editIdentity, ...servicePayload } as StoreItem)
          : await addItem(servicePayload);
      }

      if (!result || !result.success || !result.item) {
        if (result?.error) {
          console.warn('[ItemFormModal] Servidor recusou gravação do anúncio:', result.error);
        }
        setSaveError(
          sanitizeUserErrorMessage(result?.error, {
            context: 'save_item',
          })
        );
        return;
      }

      if (onItemSaved) {
        onItemSaved(result.item, Boolean(itemToEdit));
      }

      onClose();
    } catch (err: any) {
      console.error('[ItemFormModal] Erro inesperado ao salvar anúncio:', err);
      setSaveError(
        sanitizeUserErrorMessage(err?.message, {
          context: 'save_item',
        })
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      data-testid="item-form-modal-overlay"
      data-theme={isDark ? 'dark' : 'light'}
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200 ${
        isDark ? 'bg-slate-950/85' : 'bg-slate-900/45'
      }`}
    >
      
      <div
        data-testid="item-form-modal-panel"
        className={`rounded-3xl w-full max-w-3xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden my-auto border transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        
        {/* Header */}
        <div className={`px-6 py-4 border-b flex items-center justify-between transition-colors ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center space-x-2.5">
            <div className={`p-2 rounded-xl border ${
              isDark ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-blue-50 text-blue-600 border-blue-200'
            }`}>
              {activeItemType === 'veiculo' && <Car className="h-4 w-4" />}
              {activeItemType === 'imovel' && <Home className={`h-4 w-4 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />}
              {activeItemType === 'produto' && <ShoppingBag className="h-4 w-4" />}
              {activeItemType === 'servico' && <Briefcase className="h-4 w-4" />}
            </div>
            <div>
              <h3 className={`text-sm sm:text-base font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {itemToEdit ? 'Editar Anúncio' : 'Publicar Novo Item'}
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Modelo: <span className={`font-medium capitalize ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{activeItemTypeLabel}</span> ({store.name})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className={`p-2 rounded-xl transition ${
              isDark
                ? 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Formulário com Scroll */}
        <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* ========================================================================= */}
          {/* CASO SEJA IMÓVEL: INICIA DIRETO COM TIPO DE NEGÓCIO E TIPO DO IMÓVEL */}
          {/* ========================================================================= */}
          {activeItemType === 'imovel' && (
            <div className={`space-y-4 p-4 sm:p-5 rounded-2xl border ${softCardCls}`}>
              <h4 className={`text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 ${
                isDark ? 'text-emerald-400' : 'text-emerald-700'
              }`}>
                <Building2 className="h-4 w-4" />
                1. Tipo de Negócio & Tipo do Imóvel
              </h4>

              {/* TIPO DE NEGÓCIO: VENDA OU ALUGUEL */}
              <div>
                <label className={`block text-xs font-semibold mb-2 ${labelCls}`}>
                  Tipo de Negócio (Finalidade) *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTransactionType('venda')}
                    className={`flex items-center justify-center space-x-2 py-3 px-4 rounded-xl border text-xs sm:text-sm font-bold transition-all ${
                      transactionType === 'venda'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-950/20'
                        : isDark
                          ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900 hover:border-slate-400'
                    }`}
                  >
                    <Tag className="h-4 w-4" />
                    <span>Venda</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTransactionType('aluguel')}
                    className={`flex items-center justify-center space-x-2 py-3 px-4 rounded-xl border text-xs sm:text-sm font-bold transition-all ${
                      transactionType === 'aluguel'
                        ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-950/20'
                        : isDark
                          ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900 hover:border-slate-400'
                    }`}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>Aluguel / Locação</span>
                  </button>
                </div>
              </div>

              {/* TIPO DO IMÓVEL: APARTAMENTO, CASA, PONTO COMERCIAL, TERRENO */}
              <div>
                <label className={`block text-xs font-semibold mb-2 ${labelCls}`}>
                  Tipo do Imóvel *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: 'apartamento', label: 'Apartamento', icon: '🏢' },
                    { id: 'casa', label: 'Casa', icon: '🏡' },
                    { id: 'ponto_comercial', label: 'Ponto Comercial', icon: '🏬' },
                    { id: 'terreno', label: 'Terreno', icon: '📐' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPropertyType(t.id as any)}
                      className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-semibold transition-all ${
                        propertyType === t.id
                          ? isDark
                            ? 'bg-slate-800 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500'
                            : 'bg-emerald-50 border-emerald-500 text-emerald-800 ring-1 ring-emerald-500'
                          : isDark
                            ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                            : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900 hover:border-slate-400'
                      }`}
                    >
                      <span className="text-xl mb-1">{t.icon}</span>
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* VALORES: PREÇO DO IMÓVEL + CONDOMÍNIO + IPTU */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div>
                  <CurrencyInput
                    label={transactionType === 'venda' ? 'Valor de Venda (R$) *' : 'Valor do Aluguel (R$) *'}
                    required
                    placeholder={transactionType === 'venda' ? 'Ex: 1.200.000,00' : 'Ex: 2.500,00'}
                    value={priceProperty}
                    onChange={(val) => {
                      setPriceProperty(val);
                      if (val > 0) clearFieldError('priceProperty');
                    }}
                    className={fieldErrorCls('priceProperty')}
                    colorTheme="emerald"
                    isDark={isDark}
                  />
                  {renderFieldError('priceProperty')}
                </div>

                <div>
                  <CurrencyInput
                    label="Valor do Condomínio (R$)"
                    placeholder="Ex: 650,00"
                    value={condoFee}
                    onChange={setCondoFee}
                    colorTheme="slate"
                    isDark={isDark}
                  />
                </div>

                <div>
                  <CurrencyInput
                    label="IPTU Mensal (R$)"
                    placeholder="Ex: 120,00"
                    value={iptu}
                    onChange={setIptu}
                    colorTheme="slate"
                    isDark={isDark}
                  />
                </div>
              </div>

              {/* DETALHES: ÁREA, QUARTOS, BANHEIROS, VAGAS */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Área Útil (m²)</label>
                  <input
                    type="number"
                    value={areaUtil || ''}
                    onChange={(e) => setAreaUtil(Number(e.target.value))}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Quartos</label>
                  <input
                    type="number"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(Number(e.target.value))}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 flex items-center gap-1 ${labelCls}`}>
                    <Bath className={`h-3 w-3 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                    <span>Nº Banheiros</span>
                  </label>
                  <input
                    type="number"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(Number(e.target.value))}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Vagas de Garagem</label>
                  <input
                    type="number"
                    value={garageSpots}
                    onChange={(e) => setGarageSpots(Number(e.target.value))}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>
              </div>

              {/* LOCALIZAÇÃO: BAIRRO E CIDADE */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Bairro *</label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    list="item-form-neighborhood-suggestions"
                    placeholder={getMetroNeighborhoodPlaceholder(cityProperty)}
                    value={neighborhood}
                    onChange={(e) => {
                      setNeighborhood(e.target.value);
                      if (e.target.value.trim()) clearFieldError('neighborhood');
                    }}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls} ${fieldErrorCls('neighborhood')}`}
                  />
                  {renderFieldError('neighborhood')}
                  <datalist id="item-form-neighborhood-suggestions">
                    {getNeighborhoodSuggestions(cityProperty, store.state).map((suggestion) => (
                      <option key={suggestion} value={suggestion} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Cidade</label>
                  <input
                    type="text"
                    autoComplete="off"
                    list="item-form-city-suggestions"
                    placeholder="Belém"
                    value={cityProperty}
                    onChange={(e) => setCityProperty(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                  <datalist id="item-form-city-suggestions">
                    <option value="Belém" />
                    <option value="Ananindeua" />
                    <option value="Icoaraci" />
                    <option value="Marituba" />
                    <option value="Benevides" />
                  </datalist>
                </div>
              </div>

              <div>
                <label className={`block text-xs mb-1 ${labelCls}`}>
                  Comodidades & Lazer (um por linha)
                </label>
                <textarea
                  rows={2}
                  placeholder="Piscina Aquecida&#10;Varanda Gourmet&#10;Academia&#10;Portaria 24h"
                  value={amenitiesText}
                  onChange={(e) => setAmenitiesText(e.target.value)}
                  className={`w-full text-xs p-3 rounded-xl border resize-none ${fieldBaseCls}`}
                />
              </div>
            </div>
          )}

          {/* Informações Principais (Título e Descrição) */}
          <div className="space-y-3">
            <h4 className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {activeItemType === 'imovel' ? '2. Título & Descrição do Anúncio' : '1. Título & Descrição Geral'}
            </h4>

            <div>
              <label htmlFor="item-form-title" className={`block text-xs mb-1 ${labelCls}`}>
                Título do Anúncio *
              </label>
              <input
                id="item-form-title"
                type="text"
                required
                aria-invalid={Boolean(fieldErrors.title)}
                placeholder={
                  activeItemType === 'veiculo'
                    ? 'Ex: Toyota Corolla 2.0 XEi Flex Automático'
                    : activeItemType === 'imovel'
                    ? 'Ex: Apartamento 3 Quartos com Varanda Gourmet no Umarizal'
                    : activeItemType === 'produto'
                    ? 'Ex: Headphone Bluetooth Pro 850 ANC'
                    : 'Ex: Projeto Completo de Arquitetura de Interiores'
                }
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (e.target.value.trim().length >= 2) clearFieldError('title');
                }}
                className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${fieldBaseCls} ${fieldErrorCls('title')}`}
              />
              {renderFieldError('title')}
            </div>

            <div>
              <label className={`block text-xs mb-1 ${labelCls}`}>Descrição Completa</label>
              <textarea
                rows={3}
                placeholder="Detalhes, diferenciais, histórico, condições de entrega ou documentação..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`w-full text-xs sm:text-sm p-3 rounded-xl border focus:outline-none focus:border-blue-500 resize-none ${fieldBaseCls}`}
              />
            </div>

            {/* ========================================================================= */}
            {/* UPLOAD DE IMAGENS ATRAVÉS DA GALERIA DO DISPOSITIVO + URL */}
            {/* ========================================================================= */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <label className={`text-xs font-semibold flex items-center gap-1.5 ${labelCls}`}>
                  <ImageIcon className={`h-4 w-4 ${isDark ? 'text-blue-400' : 'text-blue-600'}`} />
                  <span>Fotos do Item ({imagesList.length}/20)</span>
                </label>

                {/* Input Invisível para Galeria do Dispositivo */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading || imagesList.length >= 20}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl disabled:opacity-40 border text-xs font-semibold transition ${
                    isDark
                      ? 'bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white border-blue-500/30'
                      : 'bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white border-blue-200'
                  }`}
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Processando...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      <span>Subir Fotos</span>
                    </>
                  )}
                </button>
              </div>

              <div className={`p-3 rounded-xl border text-[11px] leading-relaxed space-y-1 ${
                isDark
                  ? 'bg-slate-950/70 border-slate-800/90 text-slate-400'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}>
                <p className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>Como escolher boas fotos:</p>
                <p>
                  Prefira fotos claras e de frente para o item (JPG, PNG ou WebP até 5MB). A imagem marcada como <strong className={isDark ? 'text-blue-400' : 'text-blue-600'}>Capa (#1)</strong> aparece primeiro na vitrine. Se você ainda não tiver foto, o anúncio ficará com um aviso limpo de “Sem foto cadastrada”.
                </p>
              </div>

              {/* Alerta de Progresso */}
              {uploadProgress && (
                <div className={`flex items-center space-x-2 p-2.5 rounded-xl border text-xs animate-pulse ${
                  isDark
                    ? 'bg-blue-950/60 border-blue-800/80 text-blue-300'
                    : 'bg-blue-50 border-blue-200 text-blue-700'
                }`}>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{uploadProgress}</span>
                </div>
              )}

              {/* Alerta de Erro */}
              {uploadError && (
                <div className={`flex items-start space-x-2 p-3 rounded-xl border text-xs ${
                  isDark
                    ? 'bg-rose-950/60 border-rose-800/80 text-rose-300'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}>
                  <AlertCircle className={`h-4 w-4 shrink-0 mt-0.5 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
                  <div className="flex-1">
                    <p className="font-semibold">Erro no envio</p>
                    <p className={`text-[11px] ${isDark ? 'text-rose-300/90' : 'text-rose-600'}`}>{uploadError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadError(null)}
                    className={isDark ? 'text-rose-400 hover:text-rose-200' : 'text-rose-600 hover:text-rose-800'}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Pré-visualização das fotos com reordenação e remoção */}
              {imagesList.length > 0 && (
                <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 p-3 rounded-2xl border ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}>
                  {imagesList.map((imgUrl, idx) => (
                    <div key={idx} className={`relative group aspect-square rounded-xl overflow-hidden border flex flex-col justify-between ${
                      isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                    }`}>
                      <SafeImage
                        src={imgUrl}
                        alt={`Foto ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      
                      {/* Controles de reordenação e exclusão */}
                      <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                        <div className="flex items-center justify-between">
                          <span className="bg-slate-900/80 text-white text-[10px] font-bold px-2 py-0.5 rounded backdrop-blur">
                            #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            className="p-1 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white transition shadow"
                            title="Remover foto"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-center space-x-2">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveImage(idx, -1)}
                            className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-white disabled:opacity-30 transition"
                            title="Mover para esquerda"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === imagesList.length - 1}
                            onClick={() => handleMoveImage(idx, 1)}
                            className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-white disabled:opacity-30 transition"
                            title="Mover para direita"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {idx === 0 && (
                        <span className="absolute bottom-1.5 left-1.5 bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow z-10 pointer-events-none">
                          Capa
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Alternativa: Adicionar por Link de Imagem */}
              <div className="flex gap-2">
                <input
                  type="url"
                  placeholder="Ou cole o link direto de uma imagem (https://...)"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                  className={`flex-1 text-xs px-3 py-2 rounded-xl border focus:outline-none focus:border-blue-500 ${fieldBaseCls}`}
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  disabled={!newImageUrl.trim()}
                  className={`px-3 py-2 disabled:opacity-40 rounded-xl text-xs font-medium transition ${
                    isDark
                      ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
                  }`}
                >
                  Adicionar Link
                </button>
              </div>
              {/* Pré-visualização de como o card aparece na vitrine pública */}
              <div className={`p-3.5 rounded-2xl border space-y-2.5 ${
                isDark ? 'bg-slate-950/90 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Pré-visualização na Vitrine
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Atualiza em tempo real antes de salvar
                  </span>
                </div>
                <div className={`max-w-xs rounded-2xl overflow-hidden border shadow-sm ${
                  isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                }`}>
                  <div className={`relative aspect-[16/10] flex items-center justify-center overflow-hidden ${
                    isDark ? 'bg-slate-950' : 'bg-slate-100'
                  }`}>
                    {imagesList[0] ? (
                      <SafeImage
                        src={imagesList[0]}
                        alt={title || 'Pré-visualização do anúncio'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500 px-3 text-center">
                        <ImageIcon className="h-7 w-7 opacity-60" />
                        <span className="text-[11px] font-semibold">Sem foto cadastrada</span>
                      </div>
                    )}
                    {featured && (
                      <span className="absolute top-2 left-2 bg-amber-500 text-slate-950 text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                        ⭐ Destaque
                      </span>
                    )}
                  </div>
                  <div className="p-3 space-y-1">
                    <span className={`text-[10px] font-bold uppercase tracking-wide ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
                      {activeItemType === 'produto'
                        ? categoryProduct || 'Geral'
                        : activeItemType === 'servico'
                        ? categoryService || 'Serviço'
                        : activeItemType === 'veiculo'
                        ? `${brand || 'Marca'} ${model || ''}`.trim()
                        : neighborhood || 'Imóvel'}
                    </span>
                    <p className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {title.trim() || 'Título do anúncio aparecerá aqui'}
                    </p>
                    <p className={`text-xs font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                      {activeItemType === 'servico' && priceType === 'sob_consulta'
                        ? 'Sob Consulta'
                        : activeItemType === 'produto'
                        ? formatCurrency(promotionalPrice > 0 ? promotionalPrice : priceProduct)
                        : activeItemType === 'servico'
                        ? formatCurrency(priceService)
                        : activeItemType === 'veiculo'
                        ? formatCurrency(priceCar)
                        : formatCurrency(priceProperty)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className={`w-4 h-4 rounded text-blue-600 focus:ring-0 ${
                    isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-300'
                  }`}
                />
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  ⭐ Destacar este item na vitrine
                </span>
              </label>
              <p className={`text-[11px] pl-6 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Itens marcados como Destaque recebem um selo dourado no card e são filtrados quando o visitante clica em “Apenas Destaques” na vitrine.
              </p>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* CAMPOS ESPECÍFICOS: MODELO VEÍCULO (VENDA) */}
          {/* ========================================================================= */}
          {activeItemType === 'veiculo' && (
            <div className={`space-y-4 pt-4 border-t ${sectionDividerCls}`}>
              <h4 className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-red-400' : 'text-red-600'}`}>
                2. Ficha Técnica do Veículo
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Marca *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Toyota, Honda, BMW"
                    value={brand}
                    onChange={(e) => {
                      setBrand(e.target.value);
                      if (e.target.value.trim()) clearFieldError('brand');
                    }}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls} ${fieldErrorCls('brand')}`}
                  />
                  {renderFieldError('brand')}
                </div>

                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Modelo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Corolla, Civic, 320i"
                    value={model}
                    onChange={(e) => {
                      setModel(e.target.value);
                      if (e.target.value.trim()) clearFieldError('model');
                    }}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls} ${fieldErrorCls('model')}`}
                  />
                  {renderFieldError('model')}
                </div>

                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Versão / Motor</label>
                  <input
                    type="text"
                    placeholder="Ex: 2.0 XEi Flex Aut."
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Ano Fab.</label>
                  <input
                    type="number"
                    value={yearFab}
                    onChange={(e) => setYearFab(Number(e.target.value))}
                    className={`w-full text-xs px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Ano Mod.</label>
                  <input
                    type="number"
                    value={yearModel}
                    onChange={(e) => setYearModel(Number(e.target.value))}
                    className={`w-full text-xs px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 ${labelCls}`}>Quilometragem (KM)</label>
                  <input
                    type="number"
                    value={mileage}
                    onChange={(e) => setMileage(Number(e.target.value))}
                    className={`w-full text-xs px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <CurrencyInput
                    label="Preço de Venda (R$) *"
                    required
                    placeholder="Ex: 85.000,00"
                    value={priceCar}
                    onChange={(val) => {
                      setPriceCar(val);
                      if (val > 0) clearFieldError('priceCar');
                    }}
                    className={fieldErrorCls('priceCar')}
                    colorTheme="blue"
                    isDark={isDark}
                  />
                  {renderFieldError('priceCar')}
                </div>
              </div>

              <div>
                <label className={`block text-xs mb-1 ${labelCls}`}>
                  Opcionais e Acessórios (um por linha)
                </label>
                <textarea
                  rows={3}
                  placeholder="Ar Condicionado Digital&#10;Bancos de Couro&#10;Teto Solar&#10;Câmera de Ré"
                  value={accessoriesText}
                  onChange={(e) => setAccessoriesText(e.target.value)}
                  className={`w-full text-xs p-3 rounded-xl border resize-none ${fieldBaseCls}`}
                />
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* CAMPOS ESPECÍFICOS: MODELO PRODUTO */}
          {/* ========================================================================= */}
          {activeItemType === 'produto' && (
            <div className={`space-y-4 pt-4 border-t ${sectionDividerCls}`}>
              <h4 className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
                2. Detalhes do Produto
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="product-category-select" className={`block text-xs mb-1 ${labelCls}`}>
                    Categoria *
                  </label>
                  {!isCustomProductCategory ? (
                    <select
                      id="product-category-select"
                      value={existingCategories.includes(categoryProduct) ? categoryProduct : '__custom__'}
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setIsCustomProductCategory(true);
                          setCategoryProduct('');
                        } else {
                          setCategoryProduct(e.target.value);
                        }
                      }}
                      className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                    >
                      {existingCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      <option value="__custom__">+ Criar nova categoria...</option>
                    </select>
                  ) : (
                    <div className="space-y-1.5">
                      <input
                        id="product-category-custom"
                        type="text"
                        required
                        placeholder="Digite a nova categoria (ex: Marmitas)"
                        value={categoryProduct}
                        onChange={(e) => {
                          setCategoryProduct(e.target.value);
                          if (e.target.value.trim()) clearFieldError('categoryProduct');
                        }}
                        className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border border-blue-500/60 focus:outline-none ${
                          isDark ? 'bg-slate-950 text-slate-200' : 'bg-white text-slate-900'
                        } ${fieldErrorCls('categoryProduct')}`}
                      />
                      {renderFieldError('categoryProduct')}
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomProductCategory(false);
                          clearFieldError('categoryProduct');
                          if (!categoryProduct.trim()) setCategoryProduct(existingCategories[0] || 'Geral');
                        }}
                        className={`text-[11px] hover:underline ${isDark ? 'text-blue-400' : 'text-blue-600'}`}
                      >
                        Escolher das sugestões
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <CurrencyInput
                    label="Preço Normal (R$) *"
                    required
                    placeholder="Ex: 299,90"
                    value={priceProduct}
                    onChange={(val) => {
                      setPriceProduct(val);
                      if (val > 0) clearFieldError('priceProduct');
                    }}
                    className={fieldErrorCls('priceProduct')}
                    colorTheme="blue"
                    isDark={isDark}
                  />
                  {renderFieldError('priceProduct')}
                </div>

                <div>
                  <CurrencyInput
                    label="Preço Promocional (R$)"
                    placeholder="Ex: 249,90"
                    value={promotionalPrice}
                    onChange={(val) => {
                      setPromotionalPrice(val);
                      clearFieldError('promotionalPrice');
                    }}
                    className={fieldErrorCls('promotionalPrice')}
                    colorTheme="emerald"
                    isDark={isDark}
                  />
                  {renderFieldError('promotionalPrice')}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* CAMPOS ESPECÍFICOS: MODELO SERVIÇO */}
          {/* ========================================================================= */}
          {activeItemType === 'servico' && (
            <div className={`space-y-4 pt-4 border-t ${sectionDividerCls}`}>
              <h4 className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-purple-400' : 'text-purple-600'}`}>
                2. Detalhes do Serviço
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="service-category-select" className={`block text-xs mb-1 ${labelCls}`}>
                    Categoria *
                  </label>
                  {!isCustomServiceCategory ? (
                    <select
                      id="service-category-select"
                      value={existingCategories.includes(categoryService) ? categoryService : '__custom__'}
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setIsCustomServiceCategory(true);
                          setCategoryService('');
                        } else {
                          setCategoryService(e.target.value);
                        }
                      }}
                      className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                    >
                      {existingCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      <option value="__custom__">+ Criar nova categoria...</option>
                    </select>
                  ) : (
                    <div className="space-y-1.5">
                      <input
                        id="service-category-custom"
                        type="text"
                        required
                        placeholder="Digite a nova categoria (ex: Elétrica)"
                        value={categoryService}
                        onChange={(e) => {
                          setCategoryService(e.target.value);
                          if (e.target.value.trim()) clearFieldError('categoryService');
                        }}
                        className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border border-purple-500/60 focus:outline-none ${
                          isDark ? 'bg-slate-950 text-slate-200' : 'bg-white text-slate-900'
                        } ${fieldErrorCls('categoryService')}`}
                      />
                      {renderFieldError('categoryService')}
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomServiceCategory(false);
                          clearFieldError('categoryService');
                          if (!categoryService.trim()) setCategoryService(existingCategories[0] || 'Consultoria');
                        }}
                        className={`text-[11px] hover:underline ${isDark ? 'text-purple-400' : 'text-purple-600'}`}
                      >
                        Escolher das sugestões
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="service-price-type-select" className={`block text-xs mb-1 ${labelCls}`}>
                    Tipo de Preço
                  </label>
                  <select
                    id="service-price-type-select"
                    value={priceType}
                    onChange={(e) => {
                      const nextType = e.target.value as 'fixo' | 'a_partir_de' | 'sob_consulta';
                      setPriceType(nextType);
                      if (nextType === 'sob_consulta') clearFieldError('priceService');
                    }}
                    className={`w-full text-xs sm:text-sm px-3 py-2 rounded-xl border ${fieldBaseCls}`}
                  >
                    <option value="fixo">Preço Fixo</option>
                    <option value="a_partir_de">A partir de</option>
                    <option value="sob_consulta">Sob Consulta</option>
                  </select>
                </div>

                <div>
                  <CurrencyInput
                    label={
                      priceType === 'sob_consulta'
                        ? 'Valor do Serviço (R$ — opcional em Sob Consulta)'
                        : 'Valor do Serviço (R$) *'
                    }
                    placeholder="Ex: 1.500,00"
                    value={priceService}
                    onChange={(val) => {
                      setPriceService(val);
                      if (val > 0) clearFieldError('priceService');
                    }}
                    className={fieldErrorCls('priceService')}
                    colorTheme="purple"
                    isDark={isDark}
                  />
                  {renderFieldError('priceService')}
                </div>
              </div>

              <div>
                <label className={`block text-xs mb-1 ${labelCls}`}>
                  Itens Inclusos no Pacote (um por linha)
                </label>
                <textarea
                  rows={3}
                  placeholder="Briefing inicial&#10;Plantas Baixas e 3D&#10;Lista de Fornecedores"
                  value={includedText}
                  onChange={(e) => setIncludedText(e.target.value)}
                  className={`w-full text-xs p-3 rounded-xl border resize-none ${fieldBaseCls}`}
                />
              </div>
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                isDark
                  ? 'bg-rose-950/60 border-rose-800 text-rose-200'
                  : 'bg-rose-50 border-rose-300 text-rose-800'
              }`}
            >
              {saveError}
            </div>
          )}

          {/* Footer com Botões */}
          <div className={`pt-4 border-t flex items-center justify-end space-x-3 ${sectionDividerCls}`}>
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className={`px-4 py-2.5 rounded-xl text-xs font-medium transition disabled:opacity-50 ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
              }`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>
                {isSaving
                  ? itemToEdit
                    ? 'Salvando...'
                    : 'Publicando...'
                  : itemToEdit
                    ? 'Salvar Alterações'
                    : 'Publicar Anúncio'}
              </span>
            </button>
          </div>

        </form>

      </div>

    </div>
  );
};

