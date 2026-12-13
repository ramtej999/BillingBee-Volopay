import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, KeyboardAvoidingView, Platform, LayoutAnimation, UIManager, TouchableOpacity, Alert, RefreshControl, Image, Modal, ScrollView } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { getSalesByPhone, Sale, getUniqueProductsByPhone, updateSaleEntry, deleteSaleEntry, getSalesByNameOrPhone, getUniqueCustomers, CustomerInfo, updateCustomerNameGlobally, deleteCustomerSales } from '@/database/salesRepo';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/theme';
import { useAppTheme } from '@/context/theme-context';
import { formatCurrency, isValidPhoneNumber } from '@/utils/validation';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function SearchScreen() {
  const { colorScheme } = useAppTheme();
  const theme = Colors[colorScheme];

  const [searchPhone, setSearchPhone] = useState('');
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [productFilter, setProductFilter] = useState('');
  
  const [sales, setSales] = useState<Sale[]>([]);
  const [uniqueProducts, setUniqueProducts] = useState<string[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [recentCustomers, setRecentCustomers] = useState<CustomerInfo[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filter State
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState<'start' | 'end' | null>(null);
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});

  
  // Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editProductName, setEditProductName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editQuantity, setEditQuantity] = useState('1');
  
  // Global Customer Management State
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerInfo | null>(null);
  const [showCustomerMenu, setShowCustomerMenu] = useState(false);
  const [isEditingGlobalName, setIsEditingGlobalName] = useState(false);
  const [globalNameInput, setGlobalNameInput] = useState('');

  // Ref for scrolling to edited item
  const flatListRef = useRef<FlatList>(null);
  const [editingGroupIndex, setEditingGroupIndex] = useState<number | null>(null);

  // Share Receipt State
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareItems, setShareItems] = useState<Sale[]>([]);
  const [shareDate, setShareDate] = useState('');
  const [isSharing, setIsSharing] = useState(false);
  const receiptRef = useRef<View>(null);

  React.useEffect(() => {
    loadCustomers();
  }, []);

  // Scroll the FlatList to the editing item when the keyboard appears
  useEffect(() => {
    if (editingId && editingGroupIndex !== null) {
      // Small delay to let keyboard fully open first
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToIndex({ 
          index: editingGroupIndex, 
          animated: true, 
          viewPosition: 0.3 
        });
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [editingId, editingGroupIndex]);

  const loadCustomers = async () => {
    const customers = await getUniqueCustomers();
    setRecentCustomers(customers);
  };

  const handleGoBack = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setHasSearched(false);
    setSubmittedPhone('');
    setSales([]);
    setUniqueProducts([]);
    setProductFilter('');
    setStartDate(null);
    setEndDate(null);
    setExpandedDates({});
    loadCustomers();
  };

  const handleSearch = async (queryToSearch = searchPhone) => {
    if (queryToSearch.trim().length > 0) {
      const results = await getSalesByNameOrPhone(queryToSearch.trim());
      const products = Array.from(new Set(results.map(s => s.product_name))).sort();
      
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setSales(results);
      setUniqueProducts(products);
      setHasSearched(true);
      setSubmittedPhone(queryToSearch); 
      setSearchPhone('');
    } else {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setSales([]);
      setUniqueProducts([]);
      setHasSearched(false);
      setSubmittedPhone('');
      loadCustomers();
    }
  };

  const onRefresh = async () => {
    setIsRefreshing(true);
    if (submittedPhone) {
      await handleSearch(submittedPhone);
    } else {
      await loadCustomers();
    }
    setIsRefreshing(false);
  };

  const handleRefresh = () => {
    if (submittedPhone) {
      handleSearch(submittedPhone);
    }
  };

  const startEditing = (item: Sale, groupIndex: number) => {
    setEditingId(item.id);
    setEditProductName(item.product_name);
    setEditPrice(item.sold_price.toString());
    setEditQuantity((item.quantity || 1).toString());
    setEditingGroupIndex(groupIndex);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditProductName('');
    setEditPrice('');
    setEditQuantity('1');
    setEditingGroupIndex(null);
  };

  const saveEdit = async (id: string) => {
    const numPrice = parseFloat(editPrice);
    const numQty = parseInt(editQuantity, 10);
    if (!editProductName.trim() || isNaN(numPrice) || numPrice < 0 || isNaN(numQty) || numQty < 1) {
      alert("Please enter a valid product name, price, and quantity.");
      return;
    }
    await updateSaleEntry(id, editProductName.trim(), numPrice, numQty);
    cancelEditing();
    handleRefresh();
  };

  const handleDelete = (id: string) => {
    Alert.alert("Delete Entry", "Are you sure you want to delete this record?", [
      { text: "Cancel", style: "cancel" },
      { 
        text: "Delete", 
        style: "destructive", 
        onPress: async () => {
          await deleteSaleEntry(id);
          handleRefresh();
        } 
      }
    ]);
  };

  const handleGlobalDelete = (customer: CustomerInfo) => {
    setShowCustomerMenu(false);
    Alert.alert(
      "Delete Customer Data", 
      `Are you sure you want to delete ALL purchase history for ${customer.customer_name || customer.phone_number}? This cannot be undone.`, 
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete All", 
          style: "destructive", 
          onPress: async () => {
            await deleteCustomerSales(customer.phone_number);
            loadCustomers();
          } 
        }
      ]
    );
  };

  const openGlobalEdit = (customer: CustomerInfo) => {
    setSelectedCustomer(customer);
    setGlobalNameInput(customer.customer_name || '');
    setShowCustomerMenu(false);
    setIsEditingGlobalName(true);
  };

  const handleGlobalUpdate = async () => {
    if (selectedCustomer) {
      await updateCustomerNameGlobally(selectedCustomer.phone_number, globalNameInput.trim());
      setIsEditingGlobalName(false);
      setSelectedCustomer(null);
      loadCustomers();
    }
  };

  // Filter the sales list locally if a product filter or date range is applied
  const filteredSales = useMemo(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    let filtered = sales;
    
    if (productFilter) {
      const lowerFilter = productFilter.toLowerCase();
      filtered = filtered.filter(s => s.product_name.toLowerCase().includes(lowerFilter));
    }
    
    if (startDate) {
      filtered = filtered.filter(s => new Date(s.date) >= startDate);
    }
    if (endDate) {
      const eod = new Date(endDate);
      eod.setHours(23, 59, 59, 999);
      filtered = filtered.filter(s => new Date(s.date) <= eod);
    }
    
    return filtered;
  }, [sales, productFilter, startDate, endDate]);

  // Group filtered sales by date
  const groupedSales = useMemo(() => {
    const groups: Record<string, Sale[]> = {};
    filteredSales.forEach(s => {
      const d = new Date(s.date).toLocaleDateString();
      if (!groups[d]) groups[d] = [];
      groups[d].push(s);
    });
    return groups;
  }, [filteredSales]);

  const toggleDate = (dateStr: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedDates(prev => ({ ...prev, [dateStr]: !prev[dateStr] }));
  };

  const onDateChange = (event: DateTimePickerEvent, date?: Date) => {
    const type = showDatePicker;
    setShowDatePicker(null);
    if (event.type === 'set' && date) {
      if (type === 'start') setStartDate(date);
      if (type === 'end') setEndDate(date);
    }
  };

  const renderItem = ({ item, index, groupIndex }: { item: Sale, index: number, groupIndex: number }) => {
    // Find if there's a previous price for THIS exact product within the filtered list
    // Since it's ordered by Date DESC, the next one in the array with the same name is the previous one.
    const allMatchingProductSales = sales.filter(s => s.product_name === item.product_name);
    const currentIndex = allMatchingProductSales.findIndex(s => s.id === item.id);
    const previousSale = currentIndex >= 0 && currentIndex + 1 < allMatchingProductSales.length 
      ? allMatchingProductSales[currentIndex + 1] 
      : null;

    return (
      <Card key={item.id} style={[styles.card, editingId === item.id && { borderColor: theme.tint, borderWidth: 1 }]}>
        {editingId === item.id ? (
          <View>
            <Input 
              label="Product Name"
              value={editProductName}
              onChangeText={setEditProductName}
              style={{ marginBottom: 8 }}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <View style={{ flex: 1 }}>
                <Input 
                  label="Qty"
                  value={editQuantity}
                  onChangeText={setEditQuantity}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 2 }}>
                <Input 
                  label="Price (₹)"
                  value={editPrice}
                  onChangeText={setEditPrice}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            <View style={styles.editActionRow}>
               <Button title="Cancel" variant="secondary" onPress={cancelEditing} style={{ flex: 1, marginRight: 8, paddingVertical: 10 }} />
               <Button title="Save" onPress={() => saveEdit(item.id)} style={{ flex: 1, paddingVertical: 10 }} />
            </View>
          </View>
        ) : (
          <>
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.productName, { color: theme.text }]}>{item.product_name}</Text>
                {item.customer_name && (
                  <Text style={[styles.customerName, { color: theme.tint }]}>{item.customer_name}</Text>
                )}
              </View>
              <Text style={[styles.date, { color: theme.icon }]}>
                {new Date(item.date).toLocaleDateString()}
              </Text>
            </View>
            
            <View style={styles.priceRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.priceLabel, { color: theme.text }]}>Last Price:</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                  <Text style={[styles.qtyText, { color: theme.icon }]}>Qty: {item.quantity || 1}</Text>
                  <Text style={{ color: theme.icon, marginHorizontal: 6 }}>•</Text>
                  <Text style={{ color: theme.text, fontWeight: '500' }}>₹{item.sold_price}/-</Text>
                </View>
              </View>
              <Text style={[styles.currentPrice, { color: theme.tint }]}>
                ₹{item.sold_price * (item.quantity || 1)}/-
              </Text>
            </View>

            {previousSale && (
              <View style={styles.priceRow}>
                <Text style={[styles.priceLabel, { color: theme.icon, fontSize: 13 }]}>Previous Price:</Text>
                <Text style={[styles.previousPrice, { color: theme.icon }]}>
                  {formatCurrency(previousSale.sold_price)}
                </Text>
              </View>
            )}

            <View style={styles.actionRow}>
              <TouchableOpacity onPress={() => startEditing(item, groupIndex)} style={styles.actionBtn}>
                <Ionicons name="pencil" size={18} color={theme.tint} />
                <Text style={[styles.actionText, { color: theme.tint }]}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.actionBtn}>
                <Ionicons name="trash" size={18} color="#EF4444" />
                <Text style={[styles.actionText, { color: '#EF4444' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </Card>
    );
  };

  const openShareModal = (date: string, items: Sale[]) => {
    setShareDate(date);
    setShareItems(items);
    setShowShareModal(true);
  };

  const handleShareReceipt = async () => {
    try {
      if (!receiptRef.current) return;
      setIsSharing(true);
      await new Promise(resolve => setTimeout(resolve, 300));
      const uri = await captureRef(receiptRef, { format: 'png', quality: 1, result: 'tmpfile' });
      setShowShareModal(false);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      } else {
        Alert.alert('Not Available', 'Sharing is not supported on this device.');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to capture receipt');
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <FlatList
        ref={flatListRef}
        data={Object.entries(groupedSales)}
        keyExtractor={([date]) => date}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item: [date, daySales], index: groupIdx }) => {
          const isExpanded = !!expandedDates[date];
          return (
            <View style={{ marginBottom: 16 }}>
              <TouchableOpacity 
                style={[styles.dateHeader, { backgroundColor: theme.tint + '10', borderColor: theme.border }]}
                onPress={() => toggleDate(date)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  <Ionicons name={isExpanded ? "chevron-down" : "chevron-forward"} size={20} color={theme.tint} />
                  <Text style={[styles.dateHeaderText, { color: theme.text }]}>{date}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => openShareModal(date, daySales)}
                    style={[styles.shareDateBtn, { backgroundColor: theme.tint + '20' }]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="share-social-outline" size={16} color={theme.tint} />
                  </TouchableOpacity>
                  <View style={[styles.orderBadgeSmall, { backgroundColor: theme.tint }]}>
                    <Text style={{ color: colorScheme === 'dark' ? '#000' : '#FFF', fontSize: 10, fontWeight: 'bold' }}>
                      {daySales.length} {daySales.length === 1 ? 'item' : 'items'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
              
              {isExpanded && (
                <View style={{ marginTop: 8 }}>
                  {daySales.map((sale: Sale, idx: number) => renderItem({ item: sale, index: idx, groupIndex: groupIdx }))}

                </View>
              )}
            </View>
          );
        }}
        contentContainerStyle={[
          styles.listContainer, 
          { paddingBottom: editingId ? 320 : 100 }
        ]}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={theme.tint} />
        }
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Image 
                source={require('@/assets/images/branding-logo.jpg')} 
                style={styles.logoImage} 
              />
              <Text style={[styles.logoText, { color: theme.text }]}>Beea<Text style={{ color: theme.tint }}>Bill</Text></Text>
            </View>

            <View style={styles.searchSection}>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={[
                    styles.searchInput, 
                    { 
                      backgroundColor: theme.cardBackground, 
                      color: theme.text,
                      borderColor: theme.border,
                      paddingRight: searchPhone.length > 0 ? 40 : 16
                    }
                  ]}
                  placeholder="Enter Name or Mobile Number"
                  placeholderTextColor={theme.icon}
                  value={searchPhone}
                  onChangeText={setSearchPhone}
                  maxLength={30}
                  onSubmitEditing={() => handleSearch()}
                  returnKeyType="search"
                />
                {searchPhone.length > 0 && (
                  <TouchableOpacity style={styles.clearButtonLarge} onPress={() => setSearchPhone('')}>
                    <Ionicons name="close-circle" size={24} color={theme.icon} />
                  </TouchableOpacity>
                )}
              </View>

              <Button title="Search" onPress={() => handleSearch()} style={{ marginBottom: 12 }} />

              {hasSearched && submittedPhone.length > 0 && (
                <View style={[styles.resultsHeader, { borderBottomColor: theme.border }]}>
                  <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={20} color={theme.tint} />
                    <Text style={[styles.backText, { color: theme.tint }]}>Back</Text>
                  </TouchableOpacity>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={{ fontStyle: 'italic', color: theme.icon }} numberOfLines={1}>
                      Results for {submittedPhone}
                    </Text>
                  </View>
                  <Text style={styles.orderCount}>
                    {sales.length} {sales.length === 1 ? 'item' : 'items'}
                  </Text>
                </View>
              )}

              {hasSearched && (
                <View style={styles.filterSection}>
                  <View style={[styles.inputWrapper, { flex: 1, marginBottom: 0 }]}>
                    <TextInput
                      style={[
                        styles.filterInput, 
                        { backgroundColor: theme.cardBackground, color: theme.text, borderColor: theme.border, paddingRight: productFilter.length > 0 ? 40 : 16 }
                      ]}
                      placeholder="Filter items..."
                      placeholderTextColor={theme.icon}
                      value={productFilter}
                      onChangeText={setProductFilter}
                    />
                    {productFilter.length > 0 && (
                      <TouchableOpacity style={styles.clearButtonSmall} onPress={() => setProductFilter('')}>
                        <Ionicons name="close-circle" size={20} color={theme.icon} />
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.dateFilterBtn, { backgroundColor: startDate ? theme.tint : theme.cardBackground, borderColor: theme.border }]}
                      onPress={() => setShowDatePicker('start')}
                    >
                      <Ionicons name="calendar" size={18} color={startDate ? (colorScheme === 'dark' ? '#000' : '#FFF') : theme.tint} />
                      <Text style={{ fontSize: 10, marginLeft: 4, color: startDate ? (colorScheme === 'dark' ? '#000' : '#FFF') : theme.text }}>
                        {startDate ? startDate.toLocaleDateString() : 'From'}
                      </Text>
                      {startDate && (
                        <TouchableOpacity onPress={() => setStartDate(null)} style={{ marginLeft: 4 }}>
                          <Ionicons name="close-circle" size={14} color={colorScheme === 'dark' ? '#000' : '#FFF'} />
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.dateFilterBtn, { backgroundColor: endDate ? theme.tint : theme.cardBackground, borderColor: theme.border }]}
                      onPress={() => setShowDatePicker('end')}
                    >
                      <Ionicons name="calendar" size={18} color={endDate ? (colorScheme === 'dark' ? '#000' : '#FFF') : theme.tint} />
                      <Text style={{ fontSize: 10, marginLeft: 4, color: endDate ? (colorScheme === 'dark' ? '#000' : '#FFF') : theme.text }}>
                        {endDate ? endDate.toLocaleDateString() : 'To'}
                      </Text>
                      {endDate && (
                        <TouchableOpacity onPress={() => setEndDate(null)} style={{ marginLeft: 4 }}>
                          <Ionicons name="close-circle" size={14} color={colorScheme === 'dark' ? '#000' : '#FFF'} />
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.refreshBtn, { borderColor: theme.border, backgroundColor: theme.cardBackground }]}
                      onPress={handleRefresh}
                    >
                      <Ionicons name="refresh" size={20} color={theme.tint} />
                    </TouchableOpacity>
                  </View>

                  {showDatePicker && (
                    <DateTimePicker
                      value={showDatePicker === 'start' ? (startDate || new Date()) : (endDate || new Date())}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'inline' : 'default'}
                      onChange={onDateChange}
                      maximumDate={new Date()}
                      themeVariant={colorScheme}
                      accentColor={theme.tint}
                    />
                  )}
                </View>
              )}
            </View>

            {!hasSearched ? (
              <View style={styles.recentSection}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Customer Contacts</Text>
                {recentCustomers.length === 0 && (
                  <Text style={{ color: theme.icon, fontStyle: 'italic', paddingHorizontal: 16 }}>No customers found yet.</Text>
                )}
                {recentCustomers.map((customer) => (
                  <TouchableOpacity 
                    key={customer.phone_number} 
                    style={[styles.customerItem, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
                    onPress={() => handleSearch(customer.phone_number)}
                  >
                    <View style={[styles.avatar, { backgroundColor: theme.tint + '20' }]}>
                      <Text style={[styles.avatarText, { color: theme.tint }]}>
                        {(customer.customer_name || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[styles.customerItemName, { color: theme.text }]}>
                        {customer.customer_name || 'Unknown Client'}
                      </Text>
                      <Text style={[styles.customerItemPhone, { color: theme.icon }]}>
                        {customer.phone_number}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: 12 }}>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.orderBadge, { color: theme.tint }]}>{customer.order_count} {customer.order_count === 1 ? 'Visit' : 'Visits'}</Text>
                        <Ionicons name="chevron-forward" size={16} color={theme.icon} />
                      </View>
                      <TouchableOpacity
                        onPress={() => { setSelectedCustomer(customer); setShowCustomerMenu(true); }}
                        style={styles.ellipsisBtn}
                      >
                        <Ionicons name="ellipsis-vertical" size={20} color={theme.icon} />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                ))}
                <View style={{ height: 20 }} />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          hasSearched ? (
             <Text style={[styles.emptyText, { color: theme.icon }]}>
               No purchase history found for this customer.
             </Text>
          ) : (
            <View style={styles.instructionContainer}>
              <Text style={[styles.instructionText, { color: theme.icon }]}>
                Type a customer's name / mobile number above to view the customer's purchase history.
              </Text>
            </View>
          )
        }
      />
      {/* Customer Action Menu */}
      <Modal
        visible={showCustomerMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCustomerMenu(false)}
      >
        <TouchableOpacity 
          style={styles.modalOverlay} 
          activeOpacity={1} 
          onPress={() => setShowCustomerMenu(false)}
        >
          <View style={[styles.menuContent, { backgroundColor: theme.cardBackground }]}>
            <Text style={[styles.menuTitle, { color: theme.text }]}>
              {selectedCustomer?.customer_name || selectedCustomer?.phone_number}
            </Text>
            
            <TouchableOpacity 
              style={[styles.menuItem, { borderBottomColor: theme.border }]}
              onPress={() => selectedCustomer && openGlobalEdit(selectedCustomer)}
            >
              <Ionicons name="create-outline" size={22} color={theme.tint} />
              <Text style={[styles.menuItemText, { color: theme.text }]}>Edit Customer Name</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.menuItem}
              onPress={() => selectedCustomer && handleGlobalDelete(selectedCustomer)}
            >
              <Ionicons name="trash-outline" size={22} color="#EF4444" />
              <Text style={[styles.menuItemText, { color: '#EF4444' }]}>Delete All History</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.menuCancel, { backgroundColor: theme.border + '50' }]}
              onPress={() => setShowCustomerMenu(false)}
            >
              <Text style={[styles.menuCancelText, { color: theme.text }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Global Edit Name Modal */}
      <Modal
        visible={isEditingGlobalName}
        transparent
        animationType="slide"
        onRequestClose={() => setIsEditingGlobalName(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.editModalContent, { backgroundColor: theme.cardBackground }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Edit Customer Name</Text>
            <Text style={{ color: theme.icon, marginBottom: 16 }}>
              This will update the name for all orders of {selectedCustomer?.phone_number}
            </Text>
            
            <Input 
              label="Customer Name"
              value={globalNameInput}
              onChangeText={setGlobalNameInput}
              autoFocus
            />

            <View style={styles.modalActionRow}>
              <Button 
                title="Cancel" 
                variant="secondary" 
                onPress={() => setIsEditingGlobalName(false)} 
                style={{ flex: 1 }}
              />
              <Button 
                title="Update All" 
                onPress={handleGlobalUpdate} 
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ========== Share Receipt Modal ========== */}
      <Modal visible={showShareModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.shareModalCard, { backgroundColor: theme.background, maxHeight: '90%' }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Receipt Preview</Text>
              <TouchableOpacity onPress={() => setShowShareModal(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>

            <View style={{ marginVertical: 10, flexShrink: 1 }}>
              <ScrollView
                style={styles.receiptScrollBox}
                contentContainerStyle={{ padding: 10, paddingBottom: 40 }}
                showsVerticalScrollIndicator
              >
                <View
                  ref={receiptRef}
                  style={styles.receiptBox}
                  collapsable={false}
                >
                  <Text style={styles.rTitle}>BeeaBill Receipt</Text>
                  <Text style={styles.rDate}>{shareDate}</Text>
                  {shareItems.length > 0 && (
                    <>
                      <Text style={styles.rTo}>Customer: {shareItems[0].customer_name || 'Self'}</Text>
                      <Text style={styles.rTo}>Phone: {shareItems[0].phone_number}</Text>
                    </>
                  )}

                  <View style={styles.tHead}>
                    <Text style={[styles.c1, styles.rBold]}>SNo.</Text>
                    <Text style={[styles.c2, styles.rBold]}>Items</Text>
                    <Text style={[styles.c3, styles.rBold]}>Qty</Text>
                    <Text style={[styles.c4, styles.rBold]}>PPS</Text>
                    <Text style={[styles.c5, styles.rBold]}>FP</Text>
                  </View>

                  {shareItems.map((item, i) => {
                    const price = item.sold_price || 0;
                    const qty = item.quantity || 1;
                    const fp = Math.round(price * qty * 100) / 100;
                    return (
                      <View key={item.id} style={styles.tRow}>
                        <Text style={styles.c1}>{i + 1}</Text>
                        <Text style={styles.c2}>{item.product_name}</Text>
                        <Text style={styles.c3}>{qty}</Text>
                        <Text style={styles.c4}>₹{price.toFixed(2)}</Text>
                        <Text style={styles.c5}>₹{fp.toFixed(2)}</Text>
                      </View>
                    );
                  })}

                  <View style={{ marginTop: 15 }}>
                    <View style={{ height: 1, backgroundColor: '#333', marginBottom: 10 }} />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 15, fontWeight: '500' }}>Total Amount =</Text>
                      <Text style={{ fontSize: 15, fontWeight: '500' }}>
                        ₹{shareItems.reduce((sum, item) => sum + (item.sold_price || 0) * (item.quantity || 1), 0).toFixed(2)}
                      </Text>
                    </View>
                    <View style={{ height: 1, backgroundColor: '#333', marginVertical: 8 }} />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[styles.rBold, { fontSize: 16 }]}>Final Balance =</Text>
                    <Text style={[styles.rBold, { fontSize: 18 }]}>
                      ₹{shareItems.reduce((sum, item) => sum + (item.sold_price || 0) * (item.quantity || 1), 0).toFixed(2)}
                    </Text>
                  </View>
                </View>
              </ScrollView>
            </View>

            <Button
              title="Confirm & Send via WhatsApp"
              onPress={handleShareReceipt}
              loading={isSharing}
              style={{ marginTop: 16 }}
            />
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchSection: {
    padding: 16,
    paddingBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 10,
    gap: 12,
  },
  logoImage: {
    width: 45,
    height: 45,
    borderRadius: 8,
  },
  logoText: {
    fontSize: 24,
    fontWeight: 'bold',
    letterSpacing: -0.5,
  },
  inputWrapper: {
    position: 'relative',
    justifyContent: 'center',
    marginBottom: 12,
  },
  searchInput: {
    height: 60, // large for quick typing
    borderRadius: 8,
    paddingHorizontal: 16,
    fontSize: 18,
    borderWidth: 1,
  },
  clearButtonLarge: {
    position: 'absolute',
    right: 12,
    height: '100%',
    justifyContent: 'center',
  },
  filterInput: {
    height: 48,
    borderRadius: 8,
    paddingHorizontal: 16,
    fontSize: 15,
    borderWidth: 1,
  },
  clearButtonSmall: {
    position: 'absolute',
    right: 12,
    height: '100%',
    justifyContent: 'center',
  },
  listContainer: {
    padding: 16,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
  orderCount: {
    fontWeight: '600',
    color: '#374151',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    fontSize: 12,
    overflow: 'hidden',
  },
  card: {
    marginBottom: 12,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  productName: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  customerName: {
    fontSize: 14,
    fontWeight: '500',
    marginTop: 2,
  },
  date: {
    fontSize: 13,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  priceLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
  currentPrice: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  previousPrice: {
    fontSize: 14,
    textDecorationLine: 'line-through',
  },
  qtyText: {
    fontSize: 13,
    fontWeight: '400',
  },
  recentSection: {
    paddingBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    paddingHorizontal: 0,
  },
  customerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontWeight: 'bold',
    fontSize: 18,
  },
  customerItemName: {
    fontSize: 16,
    fontWeight: '600',
  },
  customerItemPhone: {
    fontSize: 13,
    marginTop: 2,
  },
  orderBadge: {
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 32,
    fontSize: 16,
  },
  instructionContainer: {
    marginTop: 64,
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  instructionText: {
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 24,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#ebebeb',
    gap: 16,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '500',
  },
  editActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  filterSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  dateFilterBtn: {
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dateBadge: {
    position: 'absolute',
    top: -8,
    right: -4,
    backgroundColor: '#EF4444',
    color: '#FFF',
    fontSize: 10,
    fontWeight: 'bold',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 8,
    minWidth: 16,
    textAlign: 'center',
  },
  refreshBtn: {
    height: 48,
    width: 48,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ellipsisBtn: {
    padding: 8,
    marginRight: -8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  menuContent: {
    width: '85%',
    borderRadius: 16,
    padding: 20,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  menuTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: '500',
  },
  menuCancel: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  menuCancelText: {
    fontWeight: '600',
    fontSize: 16,
  },
  editModalContent: {
    width: '90%',
    borderRadius: 16,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'space-between'
  },
  dateHeaderText: {
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  orderBadgeSmall: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  // Share Receipt Modal Styles
  shareDateBtn: {
    padding: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  shareModalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '90%',
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  receiptScrollBox: {
    backgroundColor: '#f0f0f0',
    borderRadius: 12,
  },
  receiptBox: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  rTitle: { fontSize: 22, fontWeight: 'bold', textAlign: 'center', color: '#333' },
  rDate: { textAlign: 'center', color: '#666', fontSize: 12, marginBottom: 15 },
  rTo: { fontSize: 14, color: '#444' },
  tHead: { flexDirection: 'row', borderBottomWidth: 1, paddingBottom: 8, marginTop: 15, borderBottomColor: '#333' },
  tRow: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  rBold: { fontWeight: 'bold' },
  c1: { width: 35 },
  c2: { flex: 1 },
  c3: { width: 40, textAlign: 'center' },
  c4: { width: 60, textAlign: 'right' },
  c5: { width: 70, textAlign: 'right' },
});
