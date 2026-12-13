import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, Platform, Appearance, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getAllSales, importSalesFromExcel } from '@/database/salesRepo';
import { getAllOrderForms } from '@/database/orderFormRepo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/theme';
import { useAppTheme } from '@/context/theme-context';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as XLSX from 'xlsx';
import { clearDatabase } from '@/database/db';

export default function SettingsScreen() {
  const { themeMode, setThemeMode, colorScheme } = useAppTheme();
  const theme = Colors[colorScheme];

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const toggleTheme = async () => {
    if (themeMode === 'light') {
      await setThemeMode('dark');
    } else if (themeMode === 'dark') {
      await setThemeMode('system');
    } else {
      await setThemeMode('light');
    }
  };

  const getThemeIcon = () => {
    if (themeMode === 'light') return 'sunny';
    if (themeMode === 'dark') return 'moon';
    return 'contrast';
  };

  const exportToExcel = async () => {
    try {
      setIsExporting(true);
      
      const sales = await getAllSales();
      if (sales.length === 0) {
        Alert.alert('No Data', 'There are no sales records to export.');
        return;
      }

      // 1. Sort sales by date ASC to calculate previous prices correctly
      const sortedSales = [...sales].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      const priceHistory: Record<string, number> = {};
      const excelData = sortedSales.map(sale => {
        const historyKey = `${sale.phone_number}_${sale.product_name}`;
        const prevPrice = priceHistory[historyKey];
        
        // Update history for next time this product appears for this customer
        priceHistory[historyKey] = sale.sold_price;

        const saleDate = new Date(sale.date);
        
        return {
          'Phone Number': sale.phone_number,
          'Name': sale.customer_name || 'N/A',
          'Product List': sale.product_name,
          'Quantity': sale.quantity || 1,
          'Sold Price': sale.sold_price,
          'Prev Price': prevPrice !== undefined && prevPrice !== sale.sold_price ? prevPrice : '',
          'Date': saleDate.toISOString().split('T')[0],
          'Time Stamp': saleDate.toLocaleTimeString()
        };
      });

      // Optional: Sort back to descending so Excel shows newest rows at the top
      excelData.reverse();

      // 2. Create Workbook and Worksheet
      const worksheet = XLSX.utils.json_to_sheet(excelData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Sales History");

      // 3. Order Form Sheet
      const orderForms = await getAllOrderForms();
      const orderData = orderForms.length > 0
        ? orderForms.map(o => ({
            'Date': new Date(o.date).toISOString().split('T')[0],
            'Supplier Phone': o.supplier_phone || '',
            'Supplier Name': o.supplier_name || '',
            'Product': o.product_name,
            'Qty': o.quantity,
          }))
        : [{ 'Date': '', 'Supplier Phone': '', 'Supplier Name': '', 'Product': 'No order forms yet', 'Qty': '' }];
      const orderSheet = XLSX.utils.json_to_sheet(orderData);
      XLSX.utils.book_append_sheet(workbook, orderSheet, "Order Forms");

      // 3. Generate binary string
      const wbout = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
      const fileName = `Exported_Data-${new Date().toISOString().split('T')[0]}.xlsx`;

      // 4. Android Direct Download via StorageAccessFramework
      if (Platform.OS === 'android') {
        const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        
        if (permissions.granted) {
          const uri = await FileSystem.StorageAccessFramework.createFileAsync(
            permissions.directoryUri, 
            fileName, 
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          );
          await FileSystem.writeAsStringAsync(uri, wbout, {
            encoding: FileSystem.EncodingType.Base64
          });
          Alert.alert('Success', `File saved to ${permissions.directoryUri}`);
          return;
        } else {
          Alert.alert('Permission Denied', 'Could not save directly. Falling back to share sheet.');
        }
      }

      // 5. iOS or Fallback Share/Save
      const fallbackUri = FileSystem.documentDirectory + fileName;
      await FileSystem.writeAsStringAsync(fallbackUri, wbout, {
        encoding: FileSystem.EncodingType.Base64
      });

      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(fallbackUri, {
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: 'Save Sales Export',
          UTI: 'com.microsoft.excel.xls'
        });
      } else {
        Alert.alert('Success', `File saved to device application storage.`);
      }
    } catch (error: any) {
      console.error(error);
      Alert.alert('Export Failed', error.message || 'Could not generate or share the Excel file.');
    } finally {
      setIsExporting(false);
    }
  };

  const importExcelAndMerge = async () => {
    try {
      setIsImporting(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 
          'application/vnd.ms-excel', 
          '*/*'
        ],
        copyToCacheDirectory: true
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const fileUri = result.assets[0].uri;
      
      // Read file as base64
      const b64 = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.Base64
      });

      // Parse with SheetJS
      const workbook = XLSX.read(b64, { type: 'base64' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      
      const data = XLSX.utils.sheet_to_json(worksheet) as any[];

      if (data.length === 0) {
        Alert.alert('Empty File', 'No data found in the Excel sheet.');
        return;
      }

      // Map to sales data
      const mappedSales = data.map(row => ({
        phone_number: String(row['Phone Number'] || row['phone_number'] || row['phone'] || ''),
        customer_name: String(row['Name'] || row['Customer Name'] || row['customer_name'] || row['name'] || ''),
        product_name: String(row['Product List'] || row['Product Name'] || row['product_name'] || row['product'] || ''),
        sold_price: Number(row['Sold Price'] || row['sold_price'] || row['price'] || 0),
        quantity: Number(row['Quantity'] || row['quantity'] || row['qty'] || 1),
        date: row['Date'] || row['date'] || new Date().toISOString()
      })).filter(s => s.phone_number && s.product_name && s.sold_price > 0);

      if (mappedSales.length === 0) {
        Alert.alert('Invalid Format', 'Could not find valid columns. Please ensure you have "Phone Number", "Product Name", and "Sold Price".');
        return;
      }

      const count = await importSalesFromExcel(mappedSales);
      Alert.alert('Import Successful', `Successfully imported ${count} records from the Excel file.`);
      
    } catch (error: any) {
      console.error(error);
      Alert.alert('Import Failed', error.message || 'Could not parse the Excel file.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleResetData = () => {
    Alert.alert(
      'Factory Reset',
      'Are you absolutely sure you want to delete ALL customer purchase history? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete All', 
          style: 'destructive',
          onPress: async () => {
            try {
              await clearDatabase();
              Alert.alert('Success', 'All purchase history has been deleted.');
            } catch (error) {
              Alert.alert('Error', 'Failed to clear data.');
            }
          }
        }
      ]
    );
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
      
      {/* Theme Section */}
      <Card style={styles.sectionCard}>
        <View style={styles.themeToggleContainer}>
          <Text style={[styles.title, { color: theme.text, marginBottom: 0 }]}>Select Theme : </Text>
          <TouchableOpacity 
            style={[styles.iconBox, { borderColor: theme.border, backgroundColor: theme.background }]}
            onPress={toggleTheme}
          >
            <Ionicons name={getThemeIcon()} size={24} color={theme.text} />
          </TouchableOpacity>
        </View>
      </Card>

      {/* Data Section */}
      <Card style={styles.sectionCard}>
        <Text style={[styles.title, { color: theme.text }]}>Data Management</Text>
        <Text style={[styles.description, { color: theme.icon }]}>
          Export your entire sales history directly to your device as an Excel (.xlsx) file, or import an existing sheet to merge reference data.
        </Text>
        
        <View style={styles.buttonRow}>
          <View style={styles.btnWrapper}>
            <Button 
              title="Export to Excel" 
              onPress={exportToExcel} 
              loading={isExporting}
            />
          </View>
          <View style={styles.btnWrapper}>
            <Button 
              title="Upload Excel" 
              variant="secondary"
              onPress={importExcelAndMerge} 
              loading={isImporting}
            />
          </View>
        </View>
      </Card>

      <Card style={styles.dangerZone}>
        <Text style={[styles.title, { color: '#EF4444' }]}>Danger Zone</Text>
        <Text style={[styles.description, { color: theme.icon }]}>
          Permanently delete all sales history from this device.
        </Text>
        <Button 
          title="Reset All Data" 
          onPress={handleResetData} 
          variant="danger"
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'column',
    gap: 12,
  },
  btnWrapper: {
    width: '100%',
  },
  dangerZone: {
    borderWidth: 1,
    borderColor: '#FCA5A5',
    marginBottom: 40,
  },
  sectionCard: {
    marginBottom: 24,
  },
  themeToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    marginLeft: 12,
  }
});
